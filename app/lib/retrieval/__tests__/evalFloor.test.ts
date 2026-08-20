/**
 * Retrieval eval floor test. Guards the committed offline eval record
 * (scripts/eval-results/retrieval-eval-*.json, produced by
 * `npm run eval:retrieval`): if a code change silently degrades retrieval,
 * the latest recorded scores fall below the floor here and CI fails.
 *
 * Regenerate the record: bun scripts/eval-retrieval.mjs
 */
import fs from "fs";
import path from "path";

const FLOOR = { p1: 0.75, mrr: 0.85, hitRate: 0.95 };

function latestEvalResults(): { file: string; data: any } {
	const dir = path.join(process.cwd(), "scripts", "eval-results");
	if (!fs.existsSync(dir)) {
		throw new Error(
			"scripts/eval-results/ missing — run `npm run eval:retrieval` and commit the output.",
		);
	}
	const files = fs
		.readdirSync(dir)
		.filter((f) => f.startsWith("retrieval-eval-") && f.endsWith(".json"))
		.sort();
	const latest = files[files.length - 1];
	if (!latest) {
		throw new Error("no retrieval-eval-*.json record found in scripts/eval-results/");
	}
	return { file: latest, data: JSON.parse(fs.readFileSync(path.join(dir, latest), "utf8")) };
}

function latestBaseline() {
	const { data } = latestEvalResults();
	const base = data.baseline ?? data;
	if (!base || typeof base.p1 !== "number") {
		throw new Error("eval record has no baseline — was it produced by eval-retrieval.mjs?");
	}
	return base;
}

describe("retrieval eval floor", () => {
	test(`latest committed eval meets the floor (P@1>=${FLOOR.p1}, MRR>=${FLOOR.mrr}, hitRate>=${FLOOR.hitRate})`, () => {
		const { file } = latestEvalResults();
		const base = latestBaseline();
		expect(base.queries).toBeGreaterThanOrEqual(25);
		expect(base.p1).toBeGreaterThanOrEqual(FLOOR.p1);
		expect(base.mrr).toBeGreaterThanOrEqual(FLOOR.mrr);
		expect(base.hitRate).toBeGreaterThanOrEqual(FLOOR.hitRate);
		console.log(`[eval floor] ${file}: P@1=${base.p1} MRR=${base.mrr} hitRate=${base.hitRate} n=${base.queries}`);
	});
});
