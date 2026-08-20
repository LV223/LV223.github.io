import type { RetrievalCandidate } from "./types";

export interface ContextBudget {
	maxChars: number;
	perDocChars: number;
	maxDocs: number;
}

/**
 * Context budget for the single in-browser model (Qwen2.5-0.5B).
 * The 0.5B model attends poorly to large contexts and is slow, so
 * its budget is kept intentionally small.
 */
export const CONTEXT_BUDGET: ContextBudget = {
	maxChars: 5000,
	perDocChars: 500,
	maxDocs: 12,
};

/** Trim at the last sentence boundary ("." / "?" / "!") within the limit so
 * truncation never lands mid-sentence, plus a "…" marker so the model knows
 * the text was cut. Falls back to a hard cut when no boundary exists near the
 * limit (a pathological run-on). */
export function truncateAtSentenceBoundary(text: string, maxChars: number): string {
	if (text.length <= maxChars) return text;

	const limit = Math.max(0, maxChars - 1);
	const slice = text.slice(0, limit);
	const boundary = Math.max(
		slice.lastIndexOf(". "),
		slice.lastIndexOf("? "),
		slice.lastIndexOf("! "),
		slice.lastIndexOf("."),
		slice.lastIndexOf("?"),
		slice.lastIndexOf("!"),
	);

	// No sentence boundary in the first ~2/3 of the budget: hard cut.
	if (boundary < limit * 0.66) {
		return slice + "…";
	}

	return slice.slice(0, boundary + 1) + " …";
}

export function fitToBudget(
	candidates: RetrievalCandidate[],
	budget: ContextBudget,
): RetrievalCandidate[] {
	const out: RetrievalCandidate[] = [];
	let used = 0;

	for (const c of candidates) {
		if (out.length >= budget.maxDocs) break;

		const truncated = truncateAtSentenceBoundary(c.content, budget.perDocChars);
		const cost = truncated.length;

		if (used + cost > budget.maxChars && out.length > 0) break;

		out.push({ ...c, content: truncated });
		used += cost;
	}

	return out;
}
