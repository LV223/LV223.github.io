import type {
	AssembleInput,
	RetrievalCandidate,
	RetrievalResult,
} from "./types";
import { reciprocalRankFusion } from "./fusion";
import { rerank, type RerankWeights } from "./reranker";
import { CONTEXT_BUDGET, fitToBudget, type ContextBudget } from "./budget";
import { formatContextItem } from "./format";

const PRIORITY_BY_TYPE: Record<string, number> = {
	page: 10,
	external: 7,
	app: 8,
	project: 8,
	book: 5,
	movie: 5,
	post: 4,
	paper: 4,
	resource: 4,
	model: 4,
	link: 4,
};

function docKeyFromUrl(url: string): string {
	return (url || "").replace(/^\//, "").replace(/\/$/, "");
}

function buildCandidates(input: AssembleInput): RetrievalCandidate[] {
	const candidates: RetrievalCandidate[] = [];

	for (const chunk of input.semanticChunks) {
		candidates.push({
			id: chunk.id,
			docKey: docKeyFromUrl(chunk.url),
			isWholePost: false,
			title: chunk.source,
			url: chunk.url,
			section: chunk.heading,
			content: chunk.text,
			type: chunk.type,
			priority: PRIORITY_BY_TYPE[chunk.type] ?? 4,
			sourceKind: "semantic",
			semanticScore: chunk.score ?? 0,
			keywordScore: 0,
		});
	}

	for (const hit of input.keywordHits) {
		const item = hit.item;
		candidates.push({
			id: `kw-${item.id}`,
			docKey: docKeyFromUrl(item.href),
			isWholePost: true,
			title: item.title,
			url: item.href,
			section: item.title,
			content: item.content || item.description || "",
			type: item.type,
			priority: item.priority ?? PRIORITY_BY_TYPE[item.type] ?? 4,
			sourceKind: "keyword",
			semanticScore: 0,
			keywordScore: hit.score,
		});
	}

	return candidates;
}

/**
 * Assemble the website context for a query. Pure function (no hooks / workers)
 * so it is fully unit-testable. Orchestrates:
 *   1. RRF fusion of semantic + keyword rankings
 *   2. feature-based reranking
 *   3. dedup of whole-post keyword hits when sectioned semantic chunks exist
 *   4. per-model budget fit
 *   5. navigation-aware inclusion of site-section defaults
 *
 * `budget` and `weights` are optional overrides used by the offline eval
 * harness (`scripts/eval-retrieval.mjs`) to grid-search tuning parameters
 * without mutating the production constants.
 */
export function assembleContext(
	input: AssembleInput,
	overrides?: {
		budget?: ContextBudget;
		weights?: RerankWeights;
		rrfK?: number;
	},
): RetrievalResult {
	if (input.isTrivial) {
		return { context: "", sources: [], candidates: [] };
	}

	const budget = overrides?.budget ?? CONTEXT_BUDGET;
	const weights = overrides?.weights;
	const rrfK = overrides?.rrfK;

	const candidates = buildCandidates(input);

	const semanticRank = input.semanticChunks.map((c) => ({
		id: c.id,
		score: c.score ?? 0,
	}));
	const keywordRank = input.keywordHits.map((h) => ({
		id: `kw-${h.item.id}`,
		score: h.score,
	}));

	const fused = reciprocalRankFusion([semanticRank, keywordRank], rrfK);

	let ranked = rerank(candidates, fused, weights);

	// Drop whole-post keyword hits when the same document already has
	// sectioned semantic chunks — otherwise the same post appears twice
	// (once as a section, once as a whole-post dump).
	const semanticDocKeys = new Set(
		candidates
			.filter((c) => c.sourceKind === "semantic")
			.map((c) => c.docKey),
	);
	ranked = ranked.filter(
		(c) => !(c.isWholePost && semanticDocKeys.has(c.docKey)),
	);

	if (input.isNavigation) {
		const navDefaults = input.defaultItems.map<RetrievalCandidate>(
			(item) => ({
				id: `def-${item.id}`,
				docKey: docKeyFromUrl(item.href),
				isWholePost: true,
				title: item.title,
				url: item.href,
				section: item.title,
				content: item.description || "",
				type: item.type,
				priority: item.priority ?? 9,
				sourceKind: "default",
				semanticScore: 0,
				keywordScore: 0.6,
				finalScore: 1,
			}),
		);
		ranked = [...navDefaults, ...ranked];
	}

	const fitted = fitToBudget(ranked, budget);

	const context = fitted
		.map((c, i) => formatContextItem(c, i))
		.join("\n\n");

	const sources = [...new Set(fitted.map((c) => c.title))].slice(0, 6);

	return { context, sources, candidates: fitted };
}
