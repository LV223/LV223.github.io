import { fitToBudget, CONTEXT_BUDGET } from "@/lib/retrieval/budget";
import type { RetrievalCandidate } from "@/lib/retrieval/types";

function makeCandidate(content: string, overrides: Partial<RetrievalCandidate> = {}): RetrievalCandidate {
	return {
		id: "c",
		docKey: "doc",
		isWholePost: false,
		title: "Title",
		url: "/doc",
		section: "Section",
		content,
		type: "post",
		priority: 4,
		sourceKind: "semantic",
		semanticScore: 0,
		keywordScore: 0,
		...overrides,
	};
}

describe("fitToBudget", () => {
	const budget = { maxChars: 1000, perDocChars: 600, maxDocs: 3 };

	it("caps the number of documents", () => {
		const candidates = Array.from({ length: 10 }, (_, i) =>
			makeCandidate("x".repeat(50), { id: `c${i}` }),
		);
		const out = fitToBudget(candidates, budget);
		expect(out.length).toBe(3);
	});

	it("truncates each doc to perDocChars", () => {
		const out = fitToBudget([makeCandidate("y".repeat(1000))], budget);
		expect(out[0].content.length).toBe(600);
	});

	it("stops once the total character budget is exceeded", () => {
		const candidates = [
			makeCandidate("z".repeat(600)),
			makeCandidate("z".repeat(600)),
			makeCandidate("z".repeat(600)),
		];
		const out = fitToBudget(candidates, budget);
		// First doc (600) fits; second would exceed 1000, so only 1 returned.
		expect(out.length).toBe(1);
	});

	it("exposes a per-model budget table", () => {
	expect(CONTEXT_BUDGET.maxChars).toBe(5000);
	});
});
