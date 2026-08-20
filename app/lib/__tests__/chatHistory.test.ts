import {
	trimHistory,
	estimateTokens,
	HISTORY_MAX_CHARS,
	type ChatMessage,
} from "@/lib/chatHistory";

describe("estimateTokens", () => {
	test("approximates 3.5 chars per token", () => {
		expect(estimateTokens("x".repeat(35))).toBe(10);
		expect(estimateTokens("")).toBe(0);
	});

	test("counts across a message list", () => {
		const msgs: ChatMessage[] = [
			{ role: "user", content: "hello" },
			{ role: "assistant", content: "world".repeat(10) },
		];
		const joined = msgs.map((m) => m.content).join(" ");
		expect(estimateTokens(joined)).toBe(estimateTokens("hello" + "world".repeat(10) + " "));
	});
});

describe("trimHistory", () => {
	const longMsg: ChatMessage = { role: "user", content: "x".repeat(1200) };

	test("returns history unchanged when under budget", () => {
		const msgs: ChatMessage[] = [
			{ role: "user", content: "a" },
			{ role: "assistant", content: "b" },
		];
		expect(trimHistory(msgs)).toEqual(msgs);
	});

	test("drops oldest messages until the budget fits, newest kept", () => {
		const msgs: ChatMessage[] = Array.from({ length: 40 }, (_, i) => ({
			role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
			content: `msg-${i}`.repeat(25),
		}));
		const out = trimHistory(msgs);
		expect(out.length).toBeLessThan(msgs.length);
		expect(out[out.length - 1]).toBe(msgs[msgs.length - 1]);
		const total = out.reduce((s, m) => s + m.content.length, 0);
		expect(total).toBeLessThanOrEqual(HISTORY_MAX_CHARS);
	});

	test("never drops a single oversized message entirely", () => {
		const out = trimHistory([longMsg]);
		expect(out).toHaveLength(1);
	});

	test("a custom budget is honored", () => {
		const msgs: ChatMessage[] = [longMsg, { role: "user", content: "tail" }];
		const out = trimHistory(msgs, 500);
		expect(out.map((m) => m.content)).toEqual(["tail"]);
	});
});
