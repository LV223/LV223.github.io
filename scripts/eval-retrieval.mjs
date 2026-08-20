#!/usr/bin/env bun
/**
 * Offline retrieval eval harness.
 *
 * Mirrors the browser pipeline (useSemanticSearch.search + keywordSearch +
 * assembleContext) in Node using the SAME artifacts the browser fetches:
 *   - public/chunks.json + public/embeddings.bin (built by build-chunks.mjs)
 *   - the real keyword index (app/lib/searchIndex.ts via Fuse)
 *   - the real assembleContext/reranker/fusion/budget modules
 *
 * Model: Xenova/all-MiniLM-L6-v2 (same as public/embed.worker.js).
 *
 * Usage:
 *   bun scripts/eval-retrieval.mjs              # score production config
 *   bun scripts/eval-retrieval.mjs --tune       # grid-search weights/budget
 *
 * Score: MRR + precision@k against scripts/gold-queries.json. A gold entry
 * lists ACCEPTED docKeys (e.g. ["horus"]) matching the semantic chunks'
 * per-slug urls.
 */
import { pipeline } from "@xenova/transformers";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

import { keywordSearch } from "@/lib/retrieval/keyword";
import { assembleContext } from "@/lib/retrieval/retrieve";
import { CONTEXT_BUDGET } from "@/lib/retrieval/budget";
import { DEFAULT_RERANK_WEIGHTS } from "@/lib/retrieval/reranker";
import { defaultSiteContextItems } from "@/lib/searchIndex";
import {
	computeScores,
	diversityFilter,
	toScoredChunks,
	DIVERSITY_SIM_THRESHOLD,
} from "@/lib/semanticUtils";

const CHUNKS = JSON.parse(fs.readFileSync(path.join(ROOT, "public/chunks.json"), "utf8"));
const GOLD = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/gold-queries.json"), "utf8"));

const TUNE = process.argv.includes("--tune");
const TUNE_MAX_CHARS = 5000; // keep total context constant across perDocChars scans

function loadEmbeddings() {
	const buf = fs.readFileSync(path.join(ROOT, "public/embeddings.bin"));
	const numChunks = new Int32Array(buf.buffer, 0, 1)[0];
	const dim = new Int32Array(buf.buffer, 4, 1)[0];
	const textBase = 8;
	const headingBase = 8 + numChunks * dim * 4;
	const slice = (base, i) => new Float32Array(buf.buffer, base + i * dim * 4, dim);
	const text = Array.from({ length: numChunks }, (_, i) => slice(textBase, i));
	const heading = Array.from({ length: numChunks }, (_, i) => slice(headingBase, i));
	return { text, heading };
}

const { text: textEmbeddings, heading: headingEmbeddings } = loadEmbeddings();
const chunks = CHUNKS.chunks;

let extractorPromise = null;
function getExtractor() {
	if (!extractorPromise) {
		extractorPromise = pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
	}
	return extractorPromise;
}

async function embedQuery(query) {
	const extractor = await getExtractor();
	const result = await extractor(query.trim().toLowerCase().slice(0, 512), {
		pooling: "mean",
		normalize: true,
	});
	return new Float32Array(result.data);
}

async function semanticSearch(query, topK) {
	if (!query.trim() || chunks.length === 0) return [];
	const qVec = await embedQuery(query);
	const scored = computeScores(qVec, chunks, textEmbeddings, headingEmbeddings);
	const filtered = diversityFilter(
		scored,
		textEmbeddings,
		topK,
		DIVERSITY_SIM_THRESHOLD,
		(i) => chunks[i]?.slug ?? null,
	);
	return toScoredChunks(filtered);
}

const docKey = (url) => (url || "").replace(/^\//, "").replace(/\/$/, "");

function evaluate(query, result) {
	const keys = new Set(result.candidates.map((c) => docKey(c.url)));
	const gold = query.gold;
	let bestRank = -1;
	[...keys].forEach((k, rank) => {
		if (gold.includes(k) && (bestRank === -1 || rank < bestRank)) {
			bestRank = rank;
		}
	});
	const mrr = bestRank === -1 ? 0 : 1 / (bestRank + 1);
	const hitAt = (k) => (bestRank !== -1 && bestRank < k ? 1 : 0);
	return { mrr, p1: hitAt(1), p3: hitAt(3), p5: hitAt(5), hit: bestRank !== -1 ? 1 : 0 };
}

function summarize(rows) {
	const avg = (f) => rows.reduce((s, r) => s + r[f], 0) / rows.length;
	return {
		queries: rows.length,
		mrr: avg("mrr"),
		p1: avg("p1"),
		p3: avg("p3"),
		p5: avg("p5"),
		hitRate: avg("hit"),
	};
}

function scoreConfig(cfg, queries, semCache) {
	const budget = {
		maxChars: cfg.maxChars ?? CONTEXT_BUDGET.maxChars,
		perDocChars: cfg.perDocChars ?? CONTEXT_BUDGET.perDocChars,
		maxDocs: cfg.maxDocs ?? CONTEXT_BUDGET.maxDocs,
	};
	const rows = queries.map((q) => {
		const result = assembleContext(
			{
				query: q.query,
				semanticChunks: semCache.get(q.query),
				keywordHits: keywordSearch(q.query, 12),
				defaultItems: defaultSiteContextItems,
				isNavigation: false,
				isTrivial: false,
			},
			{ budget, weights: cfg.weights, rrfK: cfg.rrfK },
		);
		return evaluate(q, result);
	});
	return summarize(rows);
}

async function main() {
	console.log(`[eval] chunks=${chunks.length} gold=${GOLD.length} tune=${TUNE}`);

	const topK = CONTEXT_BUDGET.maxDocs * 3;
	const semCache = new Map();
	for (const q of GOLD) {
		semCache.set(q.query, await semanticSearch(q.query, topK));
	}

	const baseline = scoreConfig(
		{ weights: DEFAULT_RERANK_WEIGHTS, rrfK: 60, perDocChars: CONTEXT_BUDGET.perDocChars },
		GOLD,
		semCache,
	);
	console.log("[eval] PRODUCTION CONFIG", JSON.stringify(baseline, null, 2));

	if (!TUNE) {
		const byIntent = {};
		for (const q of GOLD) {
			const result = assembleContext(
				{
					query: q.query,
					semanticChunks: semCache.get(q.query),
					keywordHits: keywordSearch(q.query, 12),
					defaultItems: defaultSiteContextItems,
					isNavigation: false,
					isTrivial: false,
				},
				{ weights: DEFAULT_RERANK_WEIGHTS, rrfK: 60 },
			);
			const row = evaluate(q, result);
			byIntent[q.intent] = byIntent[q.intent] || { count: 0, hits: 0, mrrSum: 0 };
			byIntent[q.intent].count += 1;
			byIntent[q.intent].hits += row.hit;
			byIntent[q.intent].mrrSum += row.mrr;
			if (row.hit === 0) console.log(`[eval] MISS ${q.id} (${q.intent}) "${q.query}" -> got [${result.candidates.map((c) => docKey(c.url)).slice(0, 6).join(", ")}]`);
		}
		for (const [intent, s] of Object.entries(byIntent)) {
			console.log(`[eval] intent=${intent} hitRate=${(s.hits / s.count).toFixed(2)} mrr=${(s.mrrSum / s.count).toFixed(3)} (n=${s.count})`);
		}

		const outDir = path.join(ROOT, "scripts", "eval-results");
		fs.mkdirSync(outDir, { recursive: true });
		const stamp = new Date().toISOString().slice(0, 10);
		const outFile = path.join(outDir, `retrieval-eval-${stamp}.json`);
		fs.writeFileSync(outFile, JSON.stringify({ date: stamp, gold: GOLD.length, baseline }, null, 2));
		console.log(`[eval] wrote ${outFile}`);
		return;
	}

	// ── Grid search ──────────────────────────────────────────────
	const weightGrid = [
		{ rrf: 0.55, semantic: 0.25, keyword: 0.15, priority: 0.05 }, // current
		{ rrf: 0.7, semantic: 0.15, keyword: 0.1, priority: 0.05 },
		{ rrf: 0.6, semantic: 0.25, keyword: 0.1, priority: 0.05 },
		{ rrf: 0.5, semantic: 0.3, keyword: 0.15, priority: 0.05 },
		{ rrf: 0.4, semantic: 0.35, keyword: 0.2, priority: 0.05 },
		{ rrf: 0.55, semantic: 0.15, keyword: 0.25, priority: 0.05 },
		{ rrf: 0.45, semantic: 0.25, keyword: 0.25, priority: 0.05 },
		{ rrf: 0.6, semantic: 0.2, keyword: 0.15, priority: 0.05 },
	];
	const rrfKGrid = [30, 60, 120];
	const perDocGrid = [400, 500, 700];

	let results = [];
	for (const weights of weightGrid) {
		for (const rrfK of rrfKGrid) {
			for (const perDocChars of perDocGrid) {
				const cfg = { weights, rrfK, perDocChars };
				const s = scoreConfig(cfg, GOLD, semCache);
				results.push({ config: cfg, ...s });
			}
		}
	}

	results.sort((a, b) => b.p1 - a.p1 || b.mrr - a.mrr || b.hitRate - a.hitRate);

	console.log("\n[eval] TUNING — top 10 by P@1 (then MRR):");
	for (const r of results.slice(0, 10)) {
		console.log(
			`  P@1=${r.p1.toFixed(3)} MRR=${r.mrr.toFixed(3)} hit=${r.hitRate.toFixed(3)} ` +
				`weights={rrf:${r.config.weights.rrf},sem:${r.config.weights.semantic},kw:${r.config.weights.keyword},pri:${r.config.weights.priority}} ` +
				`rrfK=${r.config.rrfK} perDoc=${r.config.perDocChars}`,
		);
	}

	const outDir = path.join(ROOT, "scripts", "eval-results");
	fs.mkdirSync(outDir, { recursive: true });
	const stamp = new Date().toISOString().slice(0, 10);
	const outFile = path.join(outDir, `tune-${stamp}.json`);
	fs.writeFileSync(outFile, JSON.stringify({ date: stamp, baseline, grid: results }, null, 2));
	console.log(`[eval] wrote ${outFile}`);
}

main().catch((e) => {
	console.error("[eval] failed:", e);
	process.exit(1);
});
