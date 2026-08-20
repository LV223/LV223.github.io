import { render, screen, act, cleanup, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { RetroTerminal as RetroTerminalComponent } from "../RetroTerminal";

// ── Module mocks ──────────────────────────────────────────
// Shared router so tests can assert on navigation targets.
const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock("next/navigation", () => ({
	useRouter: () => ({ push: mockPush, back: mockBack }),
}));

// Mutable model state, read fresh on every render by the useWebLLM mock.
// `loaded:false` boots into CLI mode; `loaded:true` boots straight into AI
// interactive mode. Loading is driven explicitly via `ai load` (boot no
// longer auto-loads the model).
const modelState: { supported: boolean; loading: boolean; loaded: boolean } = {
	supported: true,
	loading: false,
	loaded: false,
};

const mockStopGeneration = jest.fn();
const mockLoadModel = jest.fn();
const mockUnloadModel = jest.fn();
const mockPrewarmEmbeddings = jest.fn();

// When a load is triggered (via `ai load`), run this hook (set per-test) so
// tests can drive the loading -> loaded transition with rerenders.
const loadBehavior: { current: null | (() => void) } = { current: null };
mockLoadModel.mockImplementation(() => {
	loadBehavior.current?.();
});

// Controllable chat implementation, set per-test via chatImpl.current.
const chatImpl: {
	current: null | ((
		messages: unknown[],
		onToken: (t: string) => void,
		onSourcesFound: (s: string[]) => void,
	) => Promise<string>);
} = { current: null };
// Every messages array handed to chatImpl, in call order.
const receivedMessages: unknown[][] = [];

jest.mock("@/context/WebLLMContext", () => ({
	useWebLLM: () => ({
		isSupported: modelState.supported,
		isMobileDevice: false,
		isLoading: modelState.loading,
		progress: 50,
		progressText: "Loading model: 50%",
		isModelLoaded: modelState.loaded,
		error: null,
		loadModel: mockLoadModel,
		unloadModel: mockUnloadModel,
		stopGeneration: mockStopGeneration,
		prewarmEmbeddings: mockPrewarmEmbeddings,
		chatWithSiteContext: (
			messages: unknown[],
			onToken: (t: string) => void,
			onSourcesFound: (s: string[]) => void,
		) => {
			// Deep-copy: the terminal hands over its live session array, which
			// keeps mutating after the call returns (assistant turn appended).
			// Production reads it synchronously; the snapshot preserves what
			// each call actually saw.
			receivedMessages.push(JSON.parse(JSON.stringify(messages)));
			if (chatImpl.current) return chatImpl.current(messages, onToken, onSourcesFound);
			return Promise.resolve("");
		},
	}),
	MODEL_DISPLAY_NAME: "LV223-0.5B",
}));

jest.mock(
	"@/lib/posts",
	() => ({
		__esModule: true,
		default: [
			{
				_meta: { path: "horus" },
				title: "Horus Drone",
				summary: "Allen's AI drone project for Taiwan's DOD.",
				content: "Allen built an AI drone project called Horus",
			},
			{
				_meta: { path: "matrix" },
				title: "The Matrix and the No-Self Worldview",
				summary: "Philosophy of the matrix and the self.",
				content: "The matrix shows that the self is illusory.",
			},
			{
				_meta: { path: "air-posture" },
				title: "AirPosture",
				summary: "An AI posture coach built with AirPods.",
				content: "AirPosture corrects posture from AirPods motion data.",
			},
		],
	}),
	{ virtual: true },
);

// ── Test environment ──────────────────────────────────────

beforeEach(() => {
	jest.useFakeTimers();
	// jsdom has no rAF; the token batcher schedules flushes through it.
	// Route through setTimeout so fake timers control the flushes.
	global.requestAnimationFrame = ((cb: FrameRequestCallback) =>
		setTimeout(() => cb(performance.now()), 0) as unknown as number) as typeof requestAnimationFrame;
	global.cancelAnimationFrame = ((id: number) =>
		clearTimeout(id as unknown as NodeJS.Timeout)) as typeof cancelAnimationFrame;

	modelState.supported = true;
	modelState.loading = false;
	modelState.loaded = false;
	loadBehavior.current = null;
	chatImpl.current = null;
	receivedMessages.length = 0;
	mockPush.mockClear();
	mockBack.mockClear();
	mockStopGeneration.mockClear();
	mockLoadModel.mockClear();
	mockUnloadModel.mockClear();
	mockPrewarmEmbeddings.mockClear();
	window.localStorage.clear();
});

afterEach(() => {
	jest.useRealTimers();
	cleanup();
});

// ── Helpers ───────────────────────────────────────────────

// Fake timers + async/await inside useEffect: each awaited timer's
// continuation is a microtask that only runs after advanceTimersByTime
// returns. Advancing in small steps, flushing microtasks between them,
// lets the async boot chain schedule its next timer.
async function advanceMs(total: number, step = 100) {
	const steps = Math.ceil(total / step);
	for (let i = 0; i < steps; i++) {
		await act(async () => {
			jest.advanceTimersByTime(step);
		});
	}
}

function renderClosed() {
	const onClose = jest.fn();
	const utils = render(
		<RetroTerminalComponent isOpen={false} onClose={onClose} />,
	);
	return { ...utils, onClose };
}

async function openAndBoot() {
	const utils = renderClosed();
	await act(async () => {
		utils.rerender(
			<RetroTerminalComponent isOpen={true} onClose={utils.onClose} />,
		);
	});
	await advanceMs(500); // entering -> open
	await advanceMs(5000); // boot sequence + input delay
	await act(async () => {});
	return utils;
}

function typeAndSubmit(value: string) {
	const input = screen.getByLabelText("Terminal command input");
	fireEvent.change(input, { target: { value } });
	fireEvent.submit(input.closest("form") as HTMLFormElement);
}

function flushTokenBatch() {
	act(() => {
		jest.advanceTimersByTime(20);
	});
}

const outputText = () => {
	const log = screen.getByRole("log");
	return log.textContent || "";
};

// In AI interactive mode the input carries the chat label.
const aiInput = () =>
	screen.getByLabelText("Chat with the site AI").closest("input") as HTMLInputElement;

function chatQuery(value: string) {
	const input = aiInput();
	fireEvent.change(input, { target: { value } });
	fireEvent.submit(input.closest("form") as HTMLFormElement);
}

// ── Tests ─────────────────────────────────────────────────

describe("Terminal flow — detailed end-to-end", () => {
	// Boot with the model already loaded: the terminal auto-enters AI
	// interactive mode, so the input carries the chat label.
	async function openAiBoot() {
		modelState.loaded = true;
		const utils = await openAndBoot();
		expect(aiInput()).toBeInTheDocument();
		return utils;
	}

	describe("boot", () => {
		it("runs the boot sequence, prints the welcome + WebGPU banner, enables the CLI input", async () => {
			await openAndBoot();

			const out = outputText();
			expect(out).toContain("Initializing system...");
			expect(out).toContain("Loading kernel modules...");
			expect(out).toContain("LV223 Neural Engine v0.1");
			expect(out).toContain('Type "help" for available commands.');
			// jsdom has no navigator.gpu — the honest banner.
			expect(out).toContain("WebGPU not detected. Browser-based AI is unavailable.");
			// Model not loaded: boot stays in CLI mode and does NOT auto-load
			// the 350MB model (the "new ui" redesign removed boot auto-load;
			// it only happens on explicit `ai` / `ai load`).
			expect(mockLoadModel).not.toHaveBeenCalled();

			const input = screen.getByLabelText("Terminal command input");
			expect(input).toBeInTheDocument();
			expect(input).not.toBeDisabled();
		});

		it("flips into AI interactive mode once the model finishes loading", async () => {
			const utils = await openAndBoot();
			// Trigger the load through the CLI (`ai load`) — boot no longer
			// auto-loads the model; the flip itself is what's under test.
			loadBehavior.current = () => {
				modelState.loading = true;
				utils.rerender(
					<RetroTerminalComponent isOpen={true} onClose={utils.onClose} />,
				);
				setTimeout(() => {
					modelState.loading = false;
					modelState.loaded = true;
					utils.rerender(
						<RetroTerminalComponent isOpen={true} onClose={utils.onClose} />,
					);
				}, 50);
			};

			typeAndSubmit("ai load");
			await advanceMs(60);
			await act(async () => {});

			const out = outputText();
			expect(out).toContain(
				"[AI] LV223-0.5B successfully loaded!",
			);
			expect(out).toContain("Entering AI Interactive Mode. Type your message below.");
			expect(aiInput()).toBeInTheDocument();
		});

		it("never double-boots on the same open cycle (boot guard)", async () => {
			await openAndBoot();
			// Any stray re-render (e.g. a source-setter during boot) must not
			// restart the boot sequence.
			expect(outputText().split("Initializing system...").length - 1).toBe(1);
		});
	});

	describe("CLI commands", () => {
		it("help lists the commands and AI model commands", async () => {
			await openAndBoot();

			typeAndSubmit("help");
			const out = outputText();
			expect(out).toContain("Available commands:");
			expect(out).toContain("ai status");
			expect(out).toContain("ai new");
			expect(out).toContain("theme <name>");
		});

		it("ls lists sections, cd navigates, pwd reflects the path", async () => {
			const utils = await openAndBoot();

			typeAndSubmit("ls");
			expect(outputText()).toContain("Available sections:");
			expect(outputText()).toContain("context");

			typeAndSubmit("cd context");
			expect(utils.onClose).toHaveBeenCalled();
			expect(mockPush).toHaveBeenCalledWith("/context");

			typeAndSubmit("pwd");
			expect(outputText()).toContain("Current location: /context");

			typeAndSubmit("cd nosuch");
			expect(outputText()).toContain("Section not found: nosuch");
		});

		it("search lists numbered results and a number opens the post", async () => {
			const utils = await openAndBoot();

			typeAndSubmit("search matrix");
			expect(outputText()).toContain('Found 1 result for "matrix":');
			expect(outputText()).toContain("[1] The Matrix and the No-Self Worldview");
			expect(outputText()).toContain("Type a number (1-8) to open a post.");

			typeAndSubmit("1");
			expect(utils.onClose).toHaveBeenCalled();
			expect(mockPush).toHaveBeenCalledWith("/context/matrix");
		});

		it("search reports no results and errors on empty usage", async () => {
			await openAndBoot();

			typeAndSubmit("search zzz-not-a-post");
			expect(outputText()).toContain('No results found for "zzz-not-a-post"');

			typeAndSubmit("search");
			expect(outputText()).toContain("Usage: search <query>");
		});

		it("goto opens a known post and errors on unknown slugs", async () => {
			const utils = await openAndBoot();

			typeAndSubmit("goto horus");
			expect(utils.onClose).toHaveBeenCalled();
			expect(mockPush).toHaveBeenCalledWith("/context/horus");

			typeAndSubmit("goto nope");
			expect(outputText()).toContain("Post not found: nope");
			expect(outputText()).toContain("Use 'search <query>' to find posts");
		});

		it("theme lists, applies, persists, and rejects unknown names", async () => {
			await openAndBoot();

			typeAndSubmit("theme");
			expect(outputText()).toContain("Available terminal themes:");
			expect(outputText()).toContain("(current: phosphor)");

			typeAndSubmit("theme amber");
			expect(outputText()).toContain("Terminal theme set to Amber.");
			expect(window.localStorage.getItem("lv223-terminal-theme")).toBe("amber");

			typeAndSubmit("theme neon-unicorn");
			expect(outputText()).toContain("Unknown theme: neon-unicorn.");
		});

	it("unknown commands error with a hint", async () => {
		await openAndBoot();

		typeAndSubmit("frobnicate");
		expect(outputText()).toContain("Command not found: frobnicate");
		expect(outputText()).toContain('Type "help" for available commands.');
	});
	});

	describe("AI CLI commands", () => {
		it("ai status reports honesty (model name + session) when not loaded", async () => {
			await openAndBoot();

			typeAndSubmit("ai status");
			const out = outputText();
			expect(out).toContain("AI Status: Not loaded");
			expect(out).toContain("Model: LV223-0.5B");
			expect(out).toContain("Session: 0 msgs (~0 tok)");
		});

		it("ai help / ai load / ai unload route to the right handlers", async () => {
			const utils = await openAndBoot();

			typeAndSubmit("ai help");
			expect(outputText()).toContain("In-Browser AI CLI commands:");
			expect(outputText()).toContain("ai <question>");

			typeAndSubmit("ai load");
			expect(outputText()).toContain(
				"Loading LV223-0.5B... (progress shown above)",
			);
			expect(mockLoadModel).toHaveBeenCalled();

			typeAndSubmit("ai unload");
			expect(outputText()).toContain("Model successfully unloaded. WebGPU memory freed.");
			expect(mockUnloadModel).toHaveBeenCalled();
			expect(utils.onClose).not.toHaveBeenCalled();
		});

		it("rejects ai chat when WebGPU is unsupported", async () => {
			modelState.supported = false;
			await openAndBoot();

			typeAndSubmit("ai");
			const out = outputText();
			expect(out).toContain("WebGPU is not supported or enabled in this browser.");
			expect(out).toContain("Please use desktop Google Chrome, Microsoft Edge, or Brave.");
			expect(mockLoadModel).not.toHaveBeenCalled();
		});
	});

	describe("AI chat (interactive mode)", () => {
		it("streams a one-shot ai <question> from the CLI with its searching label", async () => {
			const utils = await openAiBoot();
			// Boot auto-enters AI mode; drop back to the CLI to test the
			// one-shot path.
			chatQuery("exit");
			expect(screen.getByLabelText("Terminal command input")).toBeInTheDocument();

			// No sources callback: the 🔍 status line stays visible, carrying
			// the one-shot path's searching label (a sources callback would
			// replace it with the 📄 line).
			chatImpl.current = (_messages, onToken) => {
				onToken("AirPosture uses AirPods.");
				return Promise.resolve("AirPosture uses AirPods.");
			};

			typeAndSubmit("ai what is air posture?");
			flushTokenBatch();
			await act(async () => {});

			const out = outputText();
			expect(out).toContain('🔍 Searching your site content for: "what is air posture?"...');
			expect(out).toContain("AirPosture uses AirPods.");
			expect(utils.onClose).not.toHaveBeenCalled();
		});

		it("carries the full conversation history into the next turn", async () => {
			await openAiBoot();

			chatImpl.current = (_m, onToken) => {
				onToken("AirPosture corrects posture.");
				return Promise.resolve("AirPosture corrects posture.");
			};
			chatQuery("what is air posture?");
			flushTokenBatch();
			await act(async () => {});

			chatImpl.current = (_m, onToken) => {
				onToken("From AirPods motion data.");
				return Promise.resolve("From AirPods motion data.");
			};
			chatQuery("how does it work?");
			flushTokenBatch();
			await act(async () => {});

			expect(receivedMessages).toHaveLength(2);
			expect(receivedMessages[1]).toEqual([
				{ role: "user", content: "what is air posture?" },
				{ role: "assistant", content: "AirPosture corrects posture." },
				{ role: "user", content: "how does it work?" },
			]);
		});

		it("trims over-budget history after a turn (token-aware budget)", async () => {
			await openAiBoot();

			const giant = "x".repeat(6500);
			chatImpl.current = (_m, onToken) => {
				onToken("short reply");
				return Promise.resolve("short reply");
			};
			chatQuery(giant);
			flushTokenBatch();
			await act(async () => {});

			chatImpl.current = (_m, onToken) => {
				onToken("next");
				return Promise.resolve("next");
			};
			chatQuery("next question");
			flushTokenBatch();
			await act(async () => {});

			// The giant user turn exceeded HISTORY_MAX_CHARS (6000) and was
			// dropped; the assistant reply and the newest turn survive.
			expect(receivedMessages[1].length).toBeLessThanOrEqual(2);
			const serialized = JSON.stringify(receivedMessages[1]);
			expect(serialized).not.toContain(giant);
			expect(serialized).toContain("short reply");
			expect(receivedMessages[1][receivedMessages[1].length - 1]).toEqual({
				role: "user",
				content: "next question",
			});
		});

		it("truncates the sources line past 5 sources (+N more)", async () => {
			await openAiBoot();

			chatImpl.current = (_m, _onToken, onSourcesFound) => {
				onSourcesFound(["a", "b", "c", "d", "e", "f", "g"]);
				return Promise.resolve("done");
			};

			chatQuery("list everything");
			flushTokenBatch();
			await act(async () => {});

			expect(outputText()).toContain("📄 Found 7 sources: a, b, c, d, e +2 more");
		});

		it("ignores submits while a generation is in flight (single-flight)", async () => {
			await openAiBoot();

			chatImpl.current = (_m, onToken) => {
				onToken("first answer");
				return new Promise<string>(() => {});
			};
			chatQuery("first question");
			flushTokenBatch();

			const input = aiInput();
			expect(input.disabled).toBe(true);
			expect(input.placeholder).toBe("AI is typing...");

			// Forcing a submit (even though the input is disabled) must not
			// start a second generation.
			chatQuery("second question");
			await act(async () => {});
			flushTokenBatch();

			expect(chatImpl.current).toBeDefined();
			expect(receivedMessages).toHaveLength(1);
			expect(outputText().split("🔍").length - 1).toBe(1);
		});

		it("prints [AI Error] and rolls back the failed turn", async () => {
			await openAiBoot();

			chatImpl.current = () =>
				Promise.reject(new Error("GPU exploded"));
			chatQuery("will this fail?");
			await act(async () => {});
			flushTokenBatch();

			const out = outputText();
			expect(out).toContain("[AI Error] GPU exploded");
			expect(aiInput().disabled).toBe(false);

			// The dangling user turn was popped: the next exchange starts
			// from an empty session.
			chatImpl.current = (_m, onToken) => {
				onToken("clean");
				return Promise.resolve("clean");
			};
			chatQuery("next turn");
			flushTokenBatch();
			await act(async () => {});
			expect(receivedMessages).toHaveLength(2);
			expect(receivedMessages[1]).toEqual([
				{ role: "user", content: "next turn" },
			]);
		});

		it("Escape aborts a generation first, and a second Escape closes", async () => {
			const utils = await openAiBoot();

			chatImpl.current = (_m, onToken) => {
				onToken("half ");
				return new Promise<string>(() => {});
			};
			chatQuery("long question");
			flushTokenBatch();

			fireEvent.keyDown(document, { key: "Escape" });
			await act(async () => {});
			expect(mockStopGeneration).toHaveBeenCalled();
			expect(utils.onClose).not.toHaveBeenCalled();
			expect(aiInput().disabled).toBe(false);

			fireEvent.keyDown(document, { key: "Escape" });
			expect(utils.onClose).toHaveBeenCalledTimes(1);
		});

		it("backdrop click closes; while generating it aborts first", async () => {
			const utils = await openAiBoot();

			chatImpl.current = (_m, onToken) => {
				onToken("half ");
				return new Promise<string>(() => {});
			};
			chatQuery("long question");
			flushTokenBatch();

			const backdrop = utils.container.querySelector('div[class*="inset-0"]') as HTMLElement;
			expect(backdrop).not.toBeNull();
			fireEvent.click(backdrop);
			await act(async () => {});

			expect(mockStopGeneration).toHaveBeenCalled();
			expect(utils.onClose).toHaveBeenCalled();
		});

		it("ai stop halts generation and prints a confirmation", async () => {
			await openAiBoot();

			chatImpl.current = (_m, onToken) => {
				onToken("half ");
				return new Promise<string>(() => {});
			};
			chatQuery("long question");
			flushTokenBatch();

			// Input is disabled while generating; force the submit anyway.
			const input = aiInput();
			fireEvent.change(input, { target: { value: "stop" } });
			fireEvent.submit(input.closest("form") as HTMLFormElement);
			await act(async () => {});

			expect(mockStopGeneration).toHaveBeenCalled();
			expect(outputText()).toContain("Generation stopped.");
		});

		it("close mid-generation drops late tokens; reopen boots clean", async () => {
			const utils = await openAiBoot();
			let resolveChat!: (v: string) => void;

			chatImpl.current = (_m, onToken) => {
				onToken("half ");
				return new Promise<string>((res) => {
					resolveChat = res;
				});
			};
			chatQuery("long question");
			flushTokenBatch();
			expect(outputText()).toContain("half");

			// Power off via the backdrop: abort + close in one go.
			const backdrop = utils.container.querySelector('div[class*="inset-0"]') as HTMLElement;
			fireEvent.click(backdrop);
			await act(async () => {});
			await act(async () => {
				utils.rerender(
					<RetroTerminalComponent isOpen={false} onClose={utils.onClose} />,
				);
			});
			await advanceMs(500);
			expect(screen.queryByRole("log")).not.toBeInTheDocument();

			// The engine settles late — nothing may leak into the closed
			// terminal or the reopened one.
			act(() => {
				resolveChat("late tokens that must not appear");
			});
			await act(async () => {});
			flushTokenBatch();

			await act(async () => {
				utils.rerender(
					<RetroTerminalComponent isOpen={true} onClose={utils.onClose} />,
				);
			});
			await advanceMs(500);
			await advanceMs(5000);
			await act(async () => {});

			const out = outputText();
			expect(out).not.toContain("late tokens");
			expect(out).not.toContain("half");
			expect(out).toContain("LV223 Neural Engine v0.1");
			expect(aiInput()).toBeInTheDocument();
		});
	});

	describe("terminal markdown rendering (AI responses)", () => {
		async function renderAiResponse(content: string) {
			await openAiBoot();
			chatImpl.current = (_m, onToken) => {
				onToken(content);
				return Promise.resolve(content);
			};
			chatQuery("render this");
			flushTokenBatch();
			await act(async () => {});
			return screen.getByRole("log");
		}

		it("renders headings, lists, fenced code, bold, inline code and path links", async () => {
			const log = await renderAiResponse(
				"# AirPosture\n\n- corrects posture\n- uses AirPods motion\n\n```\nconst a = 1\nconst b = 2\n```\n\nTry **bold** with `code` and /context/matrix.",
			);

			// Heading renders as a bold div, not a raw '#'.
			const headings = Array.from(log.querySelectorAll("div.font-bold"));
			expect(headings.some((h) => h.textContent === "AirPosture")).toBe(true);

			// List items get the bullet marker.
			const listItems = Array.from(log.querySelectorAll("div.pl-3"));
			expect(listItems).toHaveLength(2);
			expect(listItems.every((li) => li.textContent?.includes("•"))).toBe(true);

			// Fenced code becomes a single <pre> with both lines intact.
			const pre = log.querySelector("pre");
			expect(pre).not.toBeNull();
			expect(pre?.textContent).toContain("const a = 1");
			expect(pre?.textContent).toContain("const b = 2");

			expect(log.querySelector("strong")).toHaveTextContent("bold");
			expect(log.querySelector("code")).toHaveTextContent("code");

			// Site path became a clickable link that navigates.
			const pathSpan = Array.from(log.querySelectorAll("span")).find(
				(s) => s.textContent === "/context/matrix",
			);
			expect(pathSpan).toBeDefined();
		});

		it("clicking a rendered path link navigates and closes", async () => {
			const utils = await openAiBoot();
			chatImpl.current = (_m, onToken) => {
				onToken("See /context/matrix for details.");
				return Promise.resolve("See /context/matrix for details.");
			};
			chatQuery("where can i read it?");
			flushTokenBatch();
			await act(async () => {});

			const log = screen.getByRole("log");
			const pathSpan = Array.from(log.querySelectorAll("span")).find(
				(s) => s.textContent === "/context/matrix",
			) as HTMLElement;
			fireEvent.click(pathSpan);

			expect(mockPush).toHaveBeenCalledWith("/context/matrix");
			expect(utils.onClose).toHaveBeenCalled();
		});

		it("renders every inline token in multi-paragraph output (regex state regression)", async () => {
			// Regression: INLINE_TOKEN_RE carries the global flag; without
			// resetting lastIndex between renderInline calls, tokens on later
			// paragraphs were silently dropped.
			const log = await renderAiResponse(
				"`first` paragraph\n\n`second` paragraph\n\n`third` and /context/horus",
			);

			const codes = Array.from(log.querySelectorAll("code")).map(
				(c) => c.textContent,
			);
			expect(codes).toContain("first");
			expect(codes).toContain("second");
			expect(codes).toContain("third");
			expect(log.textContent).toContain("/context/horus");
		});

		it("leaves unmatched markdown as plain text", async () => {
			const log = await renderAiResponse(
				"*single asterisk* and **unclosed bold and `stray backtick",
			);

			expect(log.querySelector("strong")).toBeNull();
			expect(log.querySelector("code")).toBeNull();
			expect(log.textContent).toContain("*single asterisk* and **unclosed bold and `stray backtick");
		});

		it("renders an empty response without crashing and re-enables input", async () => {
			const utils = await openAiBoot();
			chatImpl.current = (_m, _onToken) => Promise.resolve("");
			chatQuery("say nothing");
			await act(async () => {});
			flushTokenBatch();
			await act(async () => {});

			expect(utils.onClose).not.toHaveBeenCalled();
			expect(aiInput().disabled).toBe(false);
		});
	});
});
