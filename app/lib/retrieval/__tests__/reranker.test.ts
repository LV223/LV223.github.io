import { rerank } from "@/lib/retrieval/reranker";
import type { RetrievalCandidate } from "@/lib/retrieval/types";

function makeCandidate(overrides: Partial<RetrievalCandidate>): RetrievalCandidate {
	return {
		id: "c",
		docKey: "doc",
		isWholePost: false,
		title: "Title",
		url: "/doc",
		section: "Section",
		content: "content",
		type: "post",
		priority: 4,
		sourceKind: "semantic",
		semanticScore: 0,
		keywordScore: 0,
		...overrides,
	};
}

describe("reranker", () => {
	it("ranks a strong semantic+rrf candidate above a keyword-only one", () => {
		const candidates = [
			makeCandidate({ id: "kw", sourceKind: "keyword", semanticScore: 0, keywordScore: 0.9, priority: 4 }),
			makeCandidate({ id: "sem", sourceKind: "semantic", semanticScore: 0.7, keywordScore: 0.1, priority: 4 }),
		];
		const fused = [
			{ id: "sem", rrf: 0.02, sources: 2 },
			{ id: "kw", rrf: 0.016, sources: 1 },
		];
		const ranked = rerank(candidates, fused);
		expect(ranked[0].id).toBe("sem");
		expect(ranked[0].finalScore).toBeGreaterThan(0);
	});

	it("assigns a finalScore to every candidate", () => {
		const candidates = [makeCandidate({ id: "a" }), makeCandidate({ id: "b" })];
		const fused = [
			{ id: "a", rrf: 0.01, sources: 1 },
			{ id: "b", rrf: 0.005, sources: 1 },
		];
		const ranked = rerank(candidates, fused);
		expect(ranked.every((c) => typeof c.finalScore === "number")).toBe(true);
	});
});
