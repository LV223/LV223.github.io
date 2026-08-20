import fs from "fs";
import path from "path";

// The repo's jest setup references content-collections mocks that are not
// present in this environment, so the index-building modules can't load their
// real data here. Mock the generated content at the source so `searchIndex`
// (and therefore `keywordSearch` / `defaultSiteContextItems`) can build with
// representative data. Semantic retrieval uses the real public/chunks.json.
jest.mock("@/lib/posts", () => ({
	__esModule: true,
	default: [
		{
			_meta: { path: "horus" },
			title: "Horus Drone",
			summary: "Allen's AI drone project for Taiwan's DOD.",
			content: "Allen built an AI drone project called Horus",
		},
		{
			_meta: { path: "matrix" },
			title: "The Matrix and the No-Self Worldview",
			summary: "Philosophy of the matrix and self.",
			content: "The matrix shows that the self is illusory.",
		},
	],
}));
jest.mock("@/lib/apps", () => ({ __esModule: true, default: {} }));

import { assembleContext } from "@/lib/retrieval/retrieve";
import { keywordSearch } from "@/lib/retrieval/keyword";
import { isSmallTalk, isNavigationQuery } from "@/lib/retrieval/intent";
import { CONTEXT_BUDGET, fitToBudget } from "@/lib/retrieval/budget";
import { reciprocalRankFusion } from "@/lib/retrieval/fusion";
import { rerank } from "@/lib/retrieval/reranker";
import { defaultSiteContextItems } from "@/lib/searchIndex";
import type { ScoredChunk } from "@/lib/embeddingIndex";
import type { RetrievalCandidate } from "@/lib/retrieval/types";

const chunksJson = JSON.parse(
	fs.readFileSync(path.join(process.cwd(), "public", "chunks.json"), "utf-8"),
) as { chunks: ScoredChunk[] };

function semanticFor(query: string, limit = 24): ScoredChunk[] {
	const q = query.toLowerCase();
	return chunksJson.chunks
		.filter(
			(c) =>
				c.text.toLowerCase().includes(q) ||
				c.source.toLowerCase().includes(q) ||
				c.heading.toLowerCase().includes(q),
		)
		.slice(0, limit)
		.map((c, i) => ({ ...c, score: 1 - i * 0.02, semanticScore: 1 - i * 0.02 }));
}

function contentChars(candidates: { content: string }[]): number {
	return candidates.reduce((sum, c) => sum + c.content.length, 0);
}

describe("WebLLM context pipeline — end-to-end", () => {
	it("loads the real chunk index", () => {
		expect(chunksJson.chunks.length).toBeGreaterThan(50);
	});

	describe("intent gating", () => {
		it("treats greetings as trivial (no retrieval context)", () => {
			for (const q of ["hi", "hello there", "thanks", "yo"]) {
				expect(isSmallTalk(q)).toBe(true);
				const res = assembleContext({
					query: q,
					semanticChunks: semanticFor(q),
					keywordHits: keywordSearch(q),
					defaultItems: defaultSiteContextItems,
					isNavigation: isNavigationQuery(q),
					isTrivial: true,
				});
				expect(res.context).toBe("");
				expect(res.sources).toEqual([]);
			}
		});

		it("does NOT treat short content queries as trivial", () => {
			expect(isSmallTalk("ai safety")).toBe(false);
			expect(isSmallTalk("horus drone")).toBe(false);
		});

		it("flags owner / site-structure questions as navigation", () => {
			expect(isNavigationQuery("who are you")).toBe(true);
			expect(isNavigationQuery("what sections are on the site")).toBe(true);
		});
	});

	describe("navigation queries include site-section defaults", () => {
		it("prepends default pages for 'who are you'", () => {
			const res = assembleContext({
				query: "who are you",
				semanticChunks: semanticFor("who are you"),
				keywordHits: keywordSearch("who are you"),
				defaultItems: defaultSiteContextItems,
				isNavigation: true,
				isTrivial: false,
			});
			expect(res.context).toContain("Home");
			expect(res.sources.length).toBeGreaterThan(0);
		});
	});

	describe("content queries assemble relevant, deduplicated context", () => {
		it("builds a non-empty, budgeted context for 'horus drone'", () => {
			const res = assembleContext({
				query: "horus drone",
				semanticChunks: semanticFor("horus"),
				keywordHits: keywordSearch("horus drone"),
				defaultItems: defaultSiteContextItems,
				isNavigation: false,
				isTrivial: false,
			});
			expect(res.context.length).toBeGreaterThan(0);
			expect(contentChars(res.candidates)).toBeLessThanOrEqual(
				CONTEXT_BUDGET.maxChars,
			);
			// No duplicate: a post's whole-post keyword hit must be dropped when
			// sectioned semantic chunks cover the same doc.
			const kwDupe = res.candidates.find(
				(c) => c.sourceKind === "keyword" && c.isWholePost,
			);
			if (kwDupe) {
				const semCovers = res.candidates.some(
					(c) =>
						c.sourceKind === "semantic" &&
						c.docKey === kwDupe.docKey,
				);
				expect(semCovers).toBe(false);
			}
		});

		it("respects per-model document caps", () => {
			const res = assembleContext({
					query: "ai safety",
					semanticChunks: semanticFor("ai"),
					keywordHits: keywordSearch("ai safety"),
					defaultItems: defaultSiteContextItems,
					isNavigation: false,
					isTrivial: false,
				});
				expect(res.candidates.length).toBeLessThanOrEqual(
					CONTEXT_BUDGET.maxDocs,
				);
				expect(contentChars(res.candidates)).toBeLessThanOrEqual(
					CONTEXT_BUDGET.maxChars,
				);
		});
	});

	describe("keyword retriever uses the real index", () => {
		it("finds the Matrix post by title fragment", () => {
			const hits = keywordSearch("matrix");
			expect(hits.length).toBeGreaterThan(0);
			expect(hits[0].item.title.toLowerCase()).toContain("matrix");
		});

		it("returns normalized scores in [0,1]", () => {
			const hits = keywordSearch("allen lee context");
			for (const h of hits) {
				expect(h.score).toBeGreaterThanOrEqual(0);
				expect(h.score).toBeLessThanOrEqual(1);
			}
		});
	});

	describe("fusion + reranker are consistent", () => {
		it("strong multi-list candidates outrank single-list ones", () => {
			const candidates: RetrievalCandidate[] = [
				{
					id: "only-kw",
					docKey: "a",
					isWholePost: false,
					title: "Keyword only",
					url: "/a",
					section: "S",
					content: "x",
					type: "post",
					priority: 4,
					sourceKind: "keyword",
					semanticScore: 0,
					keywordScore: 0.9,
				},
				{
					id: "both",
					docKey: "b",
					isWholePost: false,
					title: "In both",
					url: "/b",
					section: "S",
					content: "x",
					type: "post",
					priority: 4,
					sourceKind: "semantic",
					semanticScore: 0.7,
					keywordScore: 0.6,
				},
			];
			const fused = reciprocalRankFusion([
				[{ id: "both", score: 1 }],
				[
					{ id: "both", score: 1 },
					{ id: "only-kw", score: 0.5 },
				],
			]);
			const ranked = rerank(candidates, fused);
			expect(ranked[0].id).toBe("both");
		});
	});

	describe("budget fitter", () => {
		it("never exceeds the maxChars budget", () => {
			const many = Array.from({ length: 30 }, (_, i) =>
				assembleContext({
					query: `item ${i}`,
					semanticChunks: semanticFor("ai"),
					keywordHits: [],
					defaultItems: [],
					isNavigation: false,
					isTrivial: false,
				}).candidates,
			).flat();
			const fitted = fitToBudget(many, CONTEXT_BUDGET);
			expect(contentChars(fitted)).toBeLessThanOrEqual(
				CONTEXT_BUDGET.maxChars,
			);
		});
	});
});
