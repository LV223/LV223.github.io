import { render, screen, act, cleanup, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { RetroTerminal as RetroTerminalComponent } from "../RetroTerminal";

// ── Module mocks ──────────────────────────────────────────

jest.mock("next/navigation", () => ({
	useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));

jest.mock("next/image", () => ({
	__esModule: true,
	default: (props: any) => <img {...props} />,
}));

jest.mock("next-themes", () => ({
	useTheme: () => ({ resolvedTheme: "dark", setTheme: jest.fn() }),
}));

// Controllable chat implementation set per-test via chatImpl.current.
const mockStopGeneration = jest.fn();
const mockLoadModel = jest.fn();
const chatImpl: {
	current: null | ((
		messages: unknown[],
		onToken: (t: string) => void,
		onSourcesFound: (s: string[]) => void,
	) => Promise<string>);
} = { current: null };

jest.mock("@/context/WebLLMContext", () => ({
	useWebLLM: () => ({
		isSupported: true,
		isMobileDevice: false,
		isLoading: false,
		progress: 0,
		progressText: "",
		isModelLoaded: true,
		error: null,
		loadModel: mockLoadModel,
		unloadModel: jest.fn(),
		stopGeneration: mockStopGeneration,
		prewarmEmbeddings: jest.fn(),
		chatWithSiteContext: (messages: unknown[], onToken: (t: string) => void, onSourcesFound: (s: string[]) => void) => {
			if (chatImpl.current) return chatImpl.current(messages, onToken, onSourcesFound);
			return Promise.resolve("");
		},
	}),
	MODEL_DISPLAY_NAME: "LV223-0.5B",
}));

jest.mock(
	"@/lib/posts",
	() => ({ __esModule: true, default: [] }),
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
	chatImpl.current = null;
	mockStopGeneration.mockClear();
	mockLoadModel.mockClear();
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

async function openAndBoot() {
	const onClose = jest.fn();
	const utils = render(<RetroTerminalComponent isOpen={false} onClose={onClose} />);
	await act(async () => {
		utils.rerender(<RetroTerminalComponent isOpen={true} onClose={onClose} />);
	});
	await advanceMs(500); // entering -> open
	await advanceMs(5000); // boot sequence + input delay
	return { ...utils, onClose };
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

// ── Tests ─────────────────────────────────────────────────

describe("AI chat flow (glue: RetroTerminal x useTerminalCommands x WebLLM)", () => {
	// With isModelLoaded:true the boot auto-enters AI mode, so the input
	// starts with the "Chat with the site AI" label; everything typed goes
	// straight to the model.
	const aiInput = () =>
		screen.getByLabelText("Chat with the site AI").closest("input") as HTMLInputElement;

	function chatQuery(value: string) {
		const input = aiInput();
		fireEvent.change(input, { target: { value } });
		fireEvent.submit(input.closest("form") as HTMLFormElement);
	}

	test("ai mode streams tokens into the output line with a sources line", async () => {
		await openAndBoot();

		chatImpl.current = (messages, onToken, onSourcesFound) => {
			expect(messages).toEqual([{ role: "user", content: "what is your air posture app?" }]);
			onSourcesFound(["AirPosture"]);
			onToken("The ");
			onToken("AirPosture ");
			onToken("app corrects posture.");
			return Promise.resolve("The AirPosture app corrects posture.");
		};

		chatQuery("what is your air posture app?");
		flushTokenBatch();

		expect(outputText()).toContain("📄 Found 1 source: AirPosture");
		expect(outputText()).toContain("The AirPosture app corrects posture.");

		// Generation ended: input re-enabled.
		await act(async () => {});
		expect(aiInput().disabled).toBe(false);
	});

	test("Escape aborts an in-flight generation; late resolution is ignored", async () => {
		await openAndBoot();

		let resolveChat!: (v: string) => void;
		chatImpl.current = (_messages, onToken, onSourcesFound) => {
			onSourcesFound(["AirPosture"]);
			onToken("first ");
			return new Promise<string>((res) => {
				resolveChat = res;
			});
		};

		chatQuery("tell me about air posture");
		flushTokenBatch();

		const input = aiInput();
		expect(input.disabled).toBe(true);
		expect(input.placeholder).toBe("AI is typing...");

		// Escape stops generation first.
		fireEvent.keyDown(document, { key: "Escape" });
		await act(async () => {});
		expect(mockStopGeneration).toHaveBeenCalled();
		expect(input.disabled).toBe(false);

		// The engine settles late: its tokens must not stream, its response
		// must not append, and the dangling user turn is popped.
		act(() => {
			resolveChat("second half");
		});
		await act(async () => {});
		flushTokenBatch();
		expect(outputText()).not.toContain("second half");

		// Session stats (CLI-side) confirm the turn was rolled back.
		chatQuery("exit");
		typeAndSubmit("ai status");
		expect(outputText()).toContain("Session: 0 msgs");
	});

	test("ai new resets the session; ai status shows token counts", async () => {
		await openAndBoot();

		chatImpl.current = (_messages, onToken) => {
			onToken("hi there");
			return Promise.resolve("hi there");
		};

		chatQuery("hello");
		flushTokenBatch();
		await act(async () => {});

		chatQuery("exit");
		typeAndSubmit("ai status");
		expect(outputText()).toContain("Session: 2 msgs");

		typeAndSubmit("ai new");
		typeAndSubmit("ai status");
		expect(outputText()).toContain("Session: 0 msgs");
	});

	test("close and reopen reboots with a blank screen (no stale AI text)", async () => {
		const utils = await openAndBoot();
		const onClose = utils.onClose;

		chatImpl.current = (_messages, onToken) => {
			onToken("stale answer text");
			return Promise.resolve("stale answer text");
		};

		chatQuery("some question");
		flushTokenBatch();
		await act(async () => {});
		expect(outputText()).toContain("stale answer text");

		// Close while idle: Escape closes (the parent drives isOpen).
		fireEvent.keyDown(document, { key: "Escape" });
		expect(onClose).toHaveBeenCalled();
		await act(async () => {
			utils.rerender(<RetroTerminalComponent isOpen={false} onClose={onClose} />);
		});
		await advanceMs(500); // exiting -> closed
		// Modal unmounts when closed — the screen is gone entirely.
		expect(screen.queryByRole("log")).not.toBeInTheDocument();

		// Reopen: boot runs again for the new open cycle.
		await act(async () => {
			utils.rerender(<RetroTerminalComponent isOpen={true} onClose={onClose} />);
		});
		await advanceMs(500);
		await advanceMs(5000);
		await act(async () => {});

		expect(outputText()).not.toContain("stale answer text");
		expect(outputText()).toContain("LV223 Neural Engine v0.1");
		expect(aiInput()).toBeInTheDocument();
	});

	test("AI responses render terminal markdown (bold, code, paths)", async () => {
		await openAndBoot();

		chatImpl.current = (_messages, onToken) => {
			onToken("**bold** and `code` and /context/air");
			return Promise.resolve("**bold** and `code` and /context/air");
		};

		chatQuery("render markdown");
		flushTokenBatch();
		await act(async () => {});

		const log = screen.getByRole("log");
		expect(log.querySelector("strong")).toHaveTextContent("bold");
		expect(log.querySelector("code")).toHaveTextContent("code");
		expect(log.textContent).toContain("/context/air");
	});
});
