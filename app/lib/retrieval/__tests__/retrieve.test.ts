import { assembleContext } from "@/lib/retrieval/retrieve";
import { CONTEXT_BUDGET } from "@/lib/retrieval/budget";
import type { ScoredChunk } from "@/lib/embeddingIndex";
import type { SearchItem } from "@/lib/searchIndex";
import type { AssembleInput } from "@/lib/retrieval/types";

function makeChunk(overrides: Partial<ScoredChunk> = {}): ScoredChunk {
	return {
		id: "post-foo-sec1",
		text: "Allen built an AI drone project called Horus",
		source: "Horus Drone Project",
		slug: "foo",
		url: "/context/foo",
		heading: "Section One",
		type: "post",
		metadata: {},
		score: 0.6,
		semanticScore: 0.6,
		...overrides,
	} as ScoredChunk;
}

function makeItem(overrides: Partial<SearchItem> = {}): SearchItem {
	return {
		id: "post-foo",
		title: "Horus Drone Project",
		description: "Allen's AI drone project.",
		content: "Allen built an AI drone project called Horus. ".repeat(50),
		href: "/context/foo",
		type: "post",
		priority: 4,
		...overrides,
	} as SearchItem;
}

function makeInput(overrides: Partial<AssembleInput> = {}): AssembleInput {
	return {
		query: "horus drone",
		semanticChunks: [],
		keywordHits: [],
		defaultItems: [],
		isNavigation: false,
		isTrivial: false,
		...overrides,
	};
}

describe("assembleContext", () => {
	it("returns empty context for trivial queries", () => {
		const result = assembleContext(makeInput({ isTrivial: true }));
		expect(result.context).toBe("");
		expect(result.sources).toEqual([]);
	});

	it("includes site-section defaults for navigation queries", () => {
		const home: SearchItem = {
			id: "home",
			title: "Home",
			description: "Allen Lee's personal website",
			href: "/",
			type: "page",
			priority: 10,
		};
		const result = assembleContext(
			makeInput({ isNavigation: true, defaultItems: [home] }),
		);
		expect(result.context).toContain("Home");
		expect(result.sources).toContain("Home");
	});

	it("drops whole-post keyword hits when sectioned semantic chunks exist", () => {
		const result = assembleContext(
			makeInput({
				semanticChunks: [makeChunk()],
				keywordHits: [{ item: makeItem(), score: 0.8 }],
			}),
		);
		expect(result.candidates.some((c) => c.id === "kw-post-foo")).toBe(false);
		expect(result.candidates.some((c) => c.id === "post-foo-sec1")).toBe(true);
	});

	it("respects the per-model document budget", () => {
		const chunks = Array.from({ length: 20 }, (_, i) =>
			makeChunk({
				id: `post-${i}`,
				slug: `slug-${i}`,
				url: `/context/slug-${i}`,
				source: `Post ${i}`,
				score: 0.9 - i * 0.01,
			}),
		);
		const result = assembleContext(makeInput({ semanticChunks: chunks }));
		expect(result.candidates.length).toBeLessThanOrEqual(CONTEXT_BUDGET.maxDocs);
	});

	it("keeps whole-post keyword hits when no semantic chunk covers the doc", () => {
		const result = assembleContext(
			makeInput({ keywordHits: [{ item: makeItem(), score: 0.8 }] }),
		);
		expect(result.candidates.some((c) => c.id === "kw-post-foo")).toBe(true);
	});
});
