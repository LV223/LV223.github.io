export interface RrfEntry {
	id: string;
	rrf: number;
	sources: number;
}

/**
 * Reciprocal Rank Fusion. Each input list is an ordered ranking; the fused
 * score is the sum of 1/(k + rank) across every list that contains the id.
 * This puts semantic and keyword rankings on a single comparable scale,
 * replacing the previous (broken) approach of mixing raw cosine scores with
 * hard-coded 0.3 / 0.1 keyword scores.
 */
export function reciprocalRankFusion(
	lists: { id: string; score: number }[][],
	k = 60,
): RrfEntry[] {
	const map = new Map<string, { rrf: number; sources: number }>();

	for (const list of lists) {
		list.forEach((entry, rank) => {
			const cur = map.get(entry.id) ?? { rrf: 0, sources: 0 };
			cur.rrf += 1 / (k + rank + 1);
			cur.sources += 1;
			map.set(entry.id, cur);
		});
	}

	return [...map.entries()]
		.map(([id, v]) => ({ id, rrf: v.rrf, sources: v.sources }))
		.sort((a, b) => b.rrf - a.rrf);
}
