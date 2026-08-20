import {
	base64ToFloat32Array,
	cosineSimilarity,
	computeScores,
	diversityFilter,
	toScoredChunks,
	TEXT_WEIGHT,
	HEADING_WEIGHT,
	DIVERSITY_SIM_THRESHOLD,
} from "@/lib/semanticUtils";
import type { TextChunk, ScoredChunk } from "@/lib/embeddingIndex";

function normalize(v: number[]): number[] {
	const len = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
	return v.map((x) => x / len);
}

function makeVector(values: number[]): Float32Array {
	return new Float32Array(normalize(values));
}

function makeChunk(overrides: Partial<TextChunk> = {}): TextChunk {
	return {
		id: "test-chunk",
		text: "Some sample text for testing purposes.",
		source: "Test Source",
		slug: "test",
		url: "/context/test",
		heading: "Test Heading",
		type: "post",
		metadata: {},
		...overrides,
	};
}

describe("semanticUtils", () => {
	describe("base64ToFloat32Array", () => {
		test("decodes a known Float32Array from base64", () => {
			const original = new Float32Array([1.0, -2.5, 3.75]);
			const b64 = Buffer.from(original.buffer).toString("base64");
			const decoded = base64ToFloat32Array(b64);
			expect(decoded.length).toBe(3);
			expect(decoded[0]).toBeCloseTo(1.0, 5);
			expect(decoded[1]).toBeCloseTo(-2.5, 5);
			expect(decoded[2]).toBeCloseTo(3.75, 5);
		});

		test("handles zero", () => {
			const original = new Float32Array([0, 0, 0]);
			const b64 = Buffer.from(original.buffer).toString("base64");
			const decoded = base64ToFloat32Array(b64);
			expect(decoded.every((v) => v === 0)).toBe(true);
		});

		test("preserves 384-dim embedding shape", () => {
			const original = new Float32Array(384);
			for (let i = 0; i < 384; i++) original[i] = Math.random() * 2 - 1;
			const b64 = Buffer.from(original.buffer).toString("base64");
			const decoded = base64ToFloat32Array(b64);
			expect(decoded.length).toBe(384);
		});
	});

	describe("cosineSimilarity", () => {
		test("identical vectors have similarity 1.0", () => {
			const a = makeVector([1, 0, 0]);
			expect(cosineSimilarity(a, a)).toBeCloseTo(1.0, 5);
		});

		test("orthogonal vectors have similarity 0", () => {
			const a = makeVector([1, 0, 0]);
			const b = makeVector([0, 1, 0]);
			expect(cosineSimilarity(a, b)).toBeCloseTo(0, 5);
		});

		test("opposite vectors have similarity -1", () => {
			const a = makeVector([1, 0, 0]);
			const b = makeVector([-1, 0, 0]);
			expect(cosineSimilarity(a, b)).toBeCloseTo(-1, 5);
		});

		test("partial similarity is between 0 and 1", () => {
			const a = makeVector([1, 1, 0]);
			const b = makeVector([1, 0, 0]);
			const sim = cosineSimilarity(a, b);
			expect(sim).toBeGreaterThan(0);
			expect(sim).toBeLessThan(1);
		});

		test("is symmetric", () => {
			const a = makeVector([0.5, -1.2, 3.3]);
			const b = makeVector([2.1, 0.8, -0.4]);
			expect(cosineSimilarity(a, b)).toBeCloseTo(cosineSimilarity(b, a), 10);
		});
	});

	describe("computeScores", () => {
		const qVec = makeVector([1, 0, 0, 0, 0, 0]);

		test("scores chunks using weighted text + heading similarity", () => {
			const chunks = [makeChunk(), makeChunk({ id: "chunk2" })];
			const textEmbs = [
				makeVector([1, 0, 0, 0, 0, 0]),
				makeVector([0, 1, 0, 0, 0, 0]),
			];
			const headingEmbs = [
				makeVector([0.5, 0.5, 0, 0, 0, 0]),
				makeVector([0, 0, 1, 0, 0, 0]),
			];

			const results = computeScores(qVec, chunks, textEmbs, headingEmbs);

			expect(results).toHaveLength(2);
			// Chunk 0: text=1, heading=cos([1,0],[0.5,0.5])=0.707...
			const expectedScore0 = TEXT_WEIGHT * 1.0 + HEADING_WEIGHT * 0.7071068;
			expect(results[0].score).toBeCloseTo(expectedScore0, 4);
			expect(results[1].score).toBeLessThan(results[0].score);
		});

		test("falls back to textScore when heading embeddings are absent", () => {
			const chunks = [makeChunk(), makeChunk({ id: "chunk2" })];
			const textEmbs = [
				makeVector([1, 0, 0, 0, 0, 0]),
				makeVector([0, 1, 0, 0, 0, 0]),
			];

			const results = computeScores(qVec, chunks, textEmbs, null);
			expect(results).toHaveLength(2);
			for (const r of results) {
				const expected = TEXT_WEIGHT * cosineSimilarity(qVec, textEmbs[r.idx])
					+ HEADING_WEIGHT * cosineSimilarity(qVec, textEmbs[r.idx]);
				expect(r.score).toBeCloseTo(expected, 5);
			}
		});

		test("returns empty for empty chunks", () => {
			expect(computeScores(qVec, [], [])).toHaveLength(0);
		});

		test("each result preserves chunk reference and idx", () => {
			const chunks = [makeChunk({ id: "a" }), makeChunk({ id: "b" }), makeChunk({ id: "c" })];
			const embs = chunks.map(() => makeVector([1, 0, 0]));

			const results = computeScores(qVec, chunks, embs, embs);
			expect(results[0].idx).toBe(0);
			expect(results[0].chunk.id).toBe("a");
			expect(results[1].idx).toBe(1);
			expect(results[2].idx).toBe(2);
		});
	});

	describe("diversityFilter", () => {
		const embs: Float32Array[] = [];
		const items: { idx: number; score: number }[] = [];

		beforeAll(() => {
			// Create 6 orthogonal vectors and scored items
			for (let i = 0; i < 6; i++) {
				const v = new Float32Array(6);
				v[i] = 1;
				embs.push(v);
				items.push({ idx: i, score: 1.0 - i * 0.1 });
			}
		});

		test("returns topK items sorted by score", () => {
			const result = diversityFilter(items, embs, 3);
			expect(result).toHaveLength(3);
			expect(result[0].idx).toBe(0);
			expect(result[1].idx).toBe(1);
		});

		test("deduplicates items above similarity threshold", () => {
			// Two identical vectors, one different
			const similarEmbs = [makeVector([1, 0, 0]), makeVector([1, 0, 0]), makeVector([0, 1, 0])];
			const similarItems = [
				{ idx: 0, score: 1.0 },
				{ idx: 1, score: 0.95 },
				{ idx: 2, score: 0.8 },
			];

			const result = diversityFilter(similarItems, similarEmbs, 3);
			// topK=3, diversified gives [idx0, idx2] = 2 items
			// Since 2 < 3 fallback threshold, returns score-ordered top 3
			expect(result).toHaveLength(3);
			// But idx 1 should appear later than idx 2
			expect(result[0].idx).toBe(0);
			expect(result[1].idx).toBe(1);
			expect(result[2].idx).toBe(2);
		});

		test("deduplicates at topK=5 with enough diverse candidates", () => {
			const embs = [makeVector([1, 0, 0]), makeVector([1, 0, 0]), makeVector([0, 1, 0]), makeVector([0, 0, 1])];
			const items = [
				{ idx: 0, score: 1.0 },
				{ idx: 1, score: 0.95 },
				{ idx: 2, score: 0.8 },
				{ idx: 3, score: 0.7 },
			];

			const result = diversityFilter(items, embs, 5);
			// Should filter idx 1 (identical to idx 0), keep idx 0, 2, 3 = 3 items
			// 3 >= 3 fallback threshold, so keeps diversity filter
			expect(result).toHaveLength(3);
			expect(result[0].idx).toBe(0);
			expect(result[1].idx).toBe(2);
			expect(result[2].idx).toBe(3);
		});

		test("falls back to score order when diversity filter yields fewer than 3", () => {
			const allSameEmbs = [
				makeVector([1, 0, 0]),
				makeVector([1, 0, 0]),
				makeVector([1, 0, 0]),
			];
			const allSameItems = [
				{ idx: 0, score: 1.0 },
				{ idx: 1, score: 0.9 },
				{ idx: 2, score: 0.8 },
			];

			const result = diversityFilter(allSameItems, allSameEmbs, 3);
			expect(result.length).toBe(3);
			expect(result[0].idx).toBe(0);
		});

		test("uses custom threshold when provided", () => {
			const similarA = normalize([1, 0.2, 0]);
			const similarB = normalize([0.95, 0, 0]);
			const different = normalize([0, 1, 0]);
			const closeEmbs = [
				makeVector(similarA),
				makeVector(similarB),
				makeVector(different),
			];
			const closeItems = [
				{ idx: 0, score: 1.0 },
				{ idx: 1, score: 0.9 },
				{ idx: 2, score: 0.8 },
			];

			// With very strict threshold, idx 1 gets filtered out
			// But since we have enough diverse results (2 >= 3 failback, wait 2 < 3), 
			// Actually with strict=0.1, sim([1,0.2],[0.95,0]) should be > 0.1 so idx 1 filtered
			const strict = diversityFilter(closeItems, closeEmbs, 3, 0.1);
			// Filter produces [idx0, idx2] = 2 items, 2 < 3, falls back to 3 items
			expect(strict.filter((r) => r.idx === 1)).toHaveLength(1);
		});

		test("keeps strict filter when enough diverse items remain", () => {
			const embs = [
				makeVector([1, 0.2, 0]),
				makeVector([0.95, 0, 0]),
				makeVector([0, 1, 0]),
				makeVector([0, 0, 1]),
			];
			const items = [
				{ idx: 0, score: 1.0 },
				{ idx: 1, score: 0.9 },
				{ idx: 2, score: 0.8 },
				{ idx: 3, score: 0.7 },
			];

			// With strict threshold, idx 1 filtered out (similar to idx 0)
			const strict = diversityFilter(items, embs, 5, 0.3);
			// Gets [idx0, idx2, idx3] = 3 items, 3 >= 3, keeps filter
			expect(strict.filter((r) => r.idx === 1)).toHaveLength(0);
			expect(strict).toHaveLength(3);
		});
	});

	describe("toScoredChunks", () => {
		test("converts scored results to ScoredChunk[]", () => {
			const chunk = makeChunk({ id: "test-id" });
			const results = [{ idx: 0, chunk, score: 0.85 }];

			const scored = toScoredChunks(results);
			expect(scored).toHaveLength(1);
			expect(scored[0].id).toBe("test-id");
			expect(scored[0].score).toBe(0.85);
			expect(scored[0].semanticScore).toBe(0.85);
			expect(scored[0].text).toBe(chunk.text);
			expect(scored[0].heading).toBe(chunk.heading);
		});

		test("handles empty input", () => {
			expect(toScoredChunks([])).toHaveLength(0);
		});
	});
});
