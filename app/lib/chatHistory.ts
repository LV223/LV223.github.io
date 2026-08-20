export interface ChatMessage {
	role: string;
	content: string;
}

/**
 * Rough token estimate for plain text (~3.5 chars/token). Used instead of a
 * real tokenizer because the site is fully client-side with no heavy deps for
 * a 0.5B model's history budget.
 */
export function estimateTokens(text: string): number {
	return Math.ceil(text.length / 3.5);
}

/** History budget for the in-browser 0.5B model (~1.7K tokens ≈ well inside
 * the 32K window, and small enough that a weak model still attends to the
 * latest turns rather than drowning in old ones). */
export const HISTORY_MAX_CHARS = 6000;

/**
 * Token-aware history trim: keeps the newest messages, dropping oldest while
 * the total (content + small per-message overhead) exceeds maxChars. Always
 * keeps at least the newest message so a trim can never produce an empty
 * conversation. Applied after every assistant turn in both chat paths.
 */
export function trimHistory(
	messages: ChatMessage[],
	maxChars = HISTORY_MAX_CHARS,
): ChatMessage[] {
	const out: ChatMessage[] = [];
	let used = 0;
	for (let i = messages.length - 1; i >= 0; i--) {
		const message = messages[i];
		const cost = message.content.length + 8;
		if (out.length > 0 && used + cost > maxChars) break;
		out.unshift(message);
		used += cost;
	}
	return out;
}
