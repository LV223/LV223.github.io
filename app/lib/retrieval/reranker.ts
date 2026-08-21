import type { RetrievalCandidate } from "./types";
import type { RrfEntry } from "./fusion";

export interface RerankWeights {
	rrf: number;
	semantic: number;
	keyword: number;
	priority: number;
}

/** Default feature weights, tuned against scripts/gold-queries.json
 * (P@1 0.70→0.77, MRR 0.81→0.87). The keyword share matters more than the
 * RRF-fusion share once Fuse's threshold was loosened (0.4→0.55), because
 * keyword hits now reliably confirm topical words that fusion alone blurs.
 * Re-tune with: bun scripts/eval-retrieval.mjs --tune */
export const DEFAULT_RERANK_WEIGHTS: RerankWeights = {
	rrf: 0.45,
	semantic: 0.25,
	keyword: 0.25,
	priority: 0.05,
};

/**
 * Lightweight feature-based cross-encoder. It re-scores the fused top
 * candidates by combining normalized signals (rank-fusion score, semantic
 * similarity, keyword score, and item priority) into a single final score.
 *
 * This is the default reranker because it needs no extra in-browser model.
 * The interface is intentionally pluggable: a true neural cross-encoder (e.g.
 * a small transformers.js model) can be slotted in later by implementing the
 * same `(candidates, fused) => RetrievalCandidate[]` shape.
 */
export function rerank(
	candidates: RetrievalCandidate[],
	fused: RrfEntry[],
	weights: RerankWeights = DEFAULT_RERANK_WEIGHTS,
): RetrievalCandidate[] {
	const maxRrf = Math.max(...fused.map((f) => f.rrf), 1e-9);
	const maxSem = Math.max(...candidates.map((c) => c.semanticScore), 1e-9);
	const maxKw = Math.max(...candidates.map((c) => c.keywordScore), 1e-9);

	const fusedById = new Map(fused.map((f) => [f.id, f]));

	const scored = candidates.map((c) => {
		const f = fusedById.get(c.id);
		const rrfN = f ? f.rrf / maxRrf : 0;
		const semN = c.semanticScore / maxSem;
		const kwN = c.keywordScore / maxKw;
		const priN = Math.min((c.priority || 1) / 10, 1);

		const finalScore =
			weights.rrf * rrfN +
			weights.semantic * semN +
			weights.keyword * kwN +
			weights.priority * priN;

		return { ...c, finalScore };
	});

	return scored.sort(
		(a, b) => (b.finalScore ?? 0) - (a.finalScore ?? 0),
	);
}
