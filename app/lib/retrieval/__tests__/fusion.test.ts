import { reciprocalRankFusion } from "@/lib/retrieval/fusion";

describe("reciprocalRankFusion", () => {
	it("ranks ids present in multiple lists higher", () => {
		const a = [
			{ id: "x", score: 1 },
			{ id: "y", score: 0.5 },
		];
		const b = [
			{ id: "x", score: 1 },
			{ id: "z", score: 0.5 },
		];
		const fused = reciprocalRankFusion([a, b]);
		expect(fused[0].id).toBe("x");
		expect(fused[0].sources).toBe(2);
	});

	it("preserves order within a single list", () => {
		const list = [
			{ id: "a", score: 1 },
			{ id: "b", score: 0.8 },
			{ id: "c", score: 0.6 },
		];
		const fused = reciprocalRankFusion([list]);
		expect(fused.map((f) => f.id)).toEqual(["a", "b", "c"]);
	});

	it("returns an empty array for no lists", () => {
		expect(reciprocalRankFusion([])).toEqual([]);
	});
});
