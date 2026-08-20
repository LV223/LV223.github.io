import Fuse from "fuse.js";
import { searchIndex, type SearchItem } from "@/lib/searchIndex";
import type { KeywordHit } from "./types";

let fuseInstance: Fuse<SearchItem> | null = null;

function getFuse(): Fuse<SearchItem> {
	if (!fuseInstance) {
		fuseInstance = new Fuse(searchIndex, {
			keys: [
				{ name: "title", weight: 0.4 },
				{ name: "description", weight: 0.25 },
				{ name: "content", weight: 0.2 },
				{ name: "tags", weight: 0.15 },
			],
			includeScore: true,
			threshold: 0.55,
			ignoreLocation: true,
			minMatchCharLength: 2,
		});
	}
	return fuseInstance;
}

/**
 * Fuzzy keyword retrieval over the static site index. Returns hits ordered by
 * relevance with a normalized score in [0, 1] (1 - Fuse score). Replaces the
 * hand-rolled `searchItems` scoring, which was both less accurate and produced
 * scores on a scale incompatible with the semantic scores.
 */
export function keywordSearch(query: string, limit = 12): KeywordHit[] {
	const q = query.trim();

	if (!q) {
		return searchIndex
			.filter((i) => i.priority && i.priority >= 7)
			.sort((a, b) => (b.priority || 0) - (a.priority || 0))
			.slice(0, limit)
			.map((item) => ({ item, score: 0.5 }));
	}

	return getFuse()
		.search(q, { limit })
		.map((r) => ({
			item: r.item,
			score: r.score == null ? 0 : 1 - r.score,
		}));
}
