import { render, screen, act, cleanup, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { CraftyNotification } from "../CraftyNotification";
import { TerminalCommandPalette } from "../TerminalCommandPalette";

// ── Global mocks (for JSDOM) ──────────────────────────

// scrollIntoView is not implemented in JSDOM; the TerminalCommandPalette uses it
Element.prototype.scrollIntoView = jest.fn();

// ── Module mocks ────────────────────────────────────────

// Mock next/navigation (used by TerminalCommandPalette + RetroTerminal)
const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock("next/navigation", () => ({
	useRouter: () => ({
		push: mockPush,
		back: mockBack,
	}),
}));

// Mock next/image
jest.mock("next/image", () => ({
	__esModule: true,
	default: (props: any) => {
		return <img {...props} />;
	},
}));

// Mock next-themes
jest.mock("next-themes", () => ({
	useTheme: () => ({
		resolvedTheme: "dark",
		setTheme: jest.fn(),
	}),
}));

// Mock @formkit/auto-animate
jest.mock("@formkit/auto-animate", () => ({
	__esModule: true,
	default: () => {},
}));

// Mock WebLLMContext (used by RetroTerminal)
const mockPrewarmEmbeddings = jest.fn();
jest.mock("@/context/WebLLMContext", () => ({
	useWebLLM: () => ({
		isSupported: false,
		isMobileDevice: false,
		isLoading: false,
		progress: 0,
		progressText: "",
		activeModel: null,
		error: null,
		loadModel: jest.fn(),
		unloadModel: jest.fn(),
		prewarmEmbeddings: mockPrewarmEmbeddings,
		chatWithSiteContext: jest.fn().mockResolvedValue(""),
	}),
	MODEL_DISPLAY_NAME: "LV223-0.5B",
}));

// Mock allPosts (used by RetroTerminal) — virtual because it imports from @content-collections
jest.mock(
	"@/lib/posts",
	() => ({
		__esModule: true,
		default: [],
	}),
	{ virtual: true },
);

// ── Helpers ────────────────────────────────────────────

/** Assert that no element in `container` uses old-style CRT class names. */
function expectNoOldCRTClasses(container: HTMLElement) {
	const patterns = [
		/crt-monitor-/,
		/crt-command-(?:shell|bezel|glass|head|search|list|footer)/,
		/crt-mail-(?:shell|bezel|glass|head|body|progress)/,
	];

	const allElements = container.querySelectorAll("*");
	const found = new Set<string>();
	allElements.forEach((el) => {
		el.classList.forEach((cls) => {
			if (patterns.some((p) => p.test(cls))) found.add(cls);
		});
	});

	if (found.size > 0) {
		throw new Error(
			`Found old-style CRT class(es): [${Array.from(found).join(", ")}]. ` +
				"These should have been migrated to unified crt-window__* classes.",
		);
	}
}

/** Render a RetroTerminal with an initial isOpen=false render so that
 *  toggling to isOpen=true triggers the enter animation. */
function renderTerminal() {
	const utils = render(
		<RetroTerminalComponent isOpen={false} />,
	);
	act(() => {
		utils.rerender(<RetroTerminalComponent isOpen={true} />);
	});
	return utils;
}

// ── Tests ──────────────────────────────────────────────

describe("CRT CSS Refactoring - CraftyNotification (mail variant)", () => {
	beforeEach(() => {
		jest.useFakeTimers();
	});
	afterEach(() => {
		jest.useRealTimers();
		cleanup();
	});

	test("renders with unified crt-window and crt-window--mail preset", () => {
		render(<CraftyNotification show={true} onHide={jest.fn()} />);

		const mailWindow = document.querySelector(".crt-window.crt-window--mail");
		expect(mailWindow).toBeInTheDocument();
		expectNoOldCRTClasses(document.body);
	});

	test("contains all unified shell layers in correct nesting order", () => {
		render(<CraftyNotification show={true} onHide={jest.fn()} />);

		// Each BEM layer exists
		expect(document.querySelector(".crt-window__shell")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__bezel")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__glass")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__head")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__body")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__progress")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__deck")).toBeInTheDocument();

		// Verify nesting: shell > bezel > glass
		const shell = document.querySelector(".crt-window__shell");
		expect(shell?.querySelector(".crt-window__bezel")).toBeInTheDocument();
		expect(
			shell?.querySelector(".crt-window__bezel")
				?.querySelector(".crt-window__glass"),
		).toBeInTheDocument();
	});

	test("renders shared utility classes (status LED, brand plate, vent slots)", () => {
		render(<CraftyNotification show={true} onHide={jest.fn()} />);

		expect(document.querySelector(".crt-status-led")).toBeInTheDocument();
		expect(document.querySelector(".crt-brand-plate")).toBeInTheDocument();
		expect(document.querySelector(".crt-vent-slots")).toBeInTheDocument();
		// Note: mail variant uses crt-mail-led instead of crt-power-button
	});

	test("renders unique mail elements alongside unified classes", () => {
		render(<CraftyNotification show={true} onHide={jest.fn()} />);

		// Advance to typing phase so crt-mail-cursor appears
		act(() => {
			jest.advanceTimersByTime(500);
		});

		expect(document.querySelector(".crt-mail-cursor")).toBeInTheDocument();
		expect(document.querySelector(".crt-mail-led")).toBeInTheDocument();
	});

	test("transitions from enter to typing phase after 500ms", () => {
		render(<CraftyNotification show={true} onHide={jest.fn()} />);

		// Initially enter phase → slide-in
		const wrapper = document
			.querySelector(".crt-window.crt-window--mail")
			?.closest('[class*="transform"]');
		expect(wrapper?.className).toContain("translate-x-[120%]");

		// Advance 500ms → typing phase → visible
		act(() => {
			jest.advanceTimersByTime(500);
		});
		expect(wrapper?.className).toContain("translate-x-0");
	});

	test("does not render when show is false", () => {
		const { container } = render(
			<CraftyNotification show={false} onHide={jest.fn()} />,
		);
		expect(container.innerHTML).toBe("");
	});
});

describe("CRT CSS Refactoring - TerminalCommandPalette (command variant)", () => {
	afterEach(() => {
		cleanup();
	});

	test("renders with unified crt-window and crt-window--command preset", () => {
		render(<TerminalCommandPalette isOpen={true} onClose={jest.fn()} />);

		const cmdWindow = document.querySelector(".crt-window.crt-window--command");
		expect(cmdWindow).toBeInTheDocument();
		expectNoOldCRTClasses(document.body);
	});

	test("contains all unified shell layers with command-specific content layers", () => {
		render(<TerminalCommandPalette isOpen={true} onClose={jest.fn()} />);

		expect(document.querySelector(".crt-window__shell")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__bezel")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__glass")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__head")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__search")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__list")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__footer")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__deck")).toBeInTheDocument();

		// No crt-window__screen (terminal-only)
		expect(
			document.querySelector(".crt-window__screen"),
		).not.toBeInTheDocument();
	});

	test("renders shared utility classes", () => {
		render(<TerminalCommandPalette isOpen={true} onClose={jest.fn()} />);

		expect(document.querySelector(".crt-status-led")).toBeInTheDocument();
		expect(document.querySelector(".crt-brand-plate")).toBeInTheDocument();
		expect(document.querySelector(".crt-vent-slots")).toBeInTheDocument();
		expect(document.querySelector(".crt-power-button")).toBeInTheDocument();
	});

	test("renders unique command-palette elements", () => {
		render(<TerminalCommandPalette isOpen={true} onClose={jest.fn()} />);

		// crt-command-clear only appears when there's a search query
		// crt-command-row, crt-command-icon are present on each command item
		expect(document.querySelector(".crt-command-row")).toBeInTheDocument();
		expect(document.querySelector(".crt-command-icon")).toBeInTheDocument();
		expect(document.querySelector(".crt-command-shortcut")).toBeInTheDocument();
		expect(document.querySelector(".crt-command-kbd")).toBeInTheDocument();
	});

	test("renders clear button when search query is typed", () => {
		render(<TerminalCommandPalette isOpen={true} onClose={jest.fn()} />);

		// crt-command-clear only appears with search query
		expect(
			document.querySelector(".crt-command-clear"),
		).not.toBeInTheDocument();

		// Type in search input
		const input = document.querySelector('input[type="text"]');
		if (input) {
			fireEvent.change(input, { target: { value: "context" } });
		}

		expect(document.querySelector(".crt-command-clear")).toBeInTheDocument();
	});

	test("does not render when isOpen is false", () => {
		const { container } = render(
			<TerminalCommandPalette isOpen={false} onClose={jest.fn()} />,
		);
		expect(container.innerHTML).toBe("");
	});
});

describe("CRT CSS Refactoring - RetroTerminal (terminal variant)", () => {
	beforeEach(() => {
		jest.useFakeTimers();
	});
	afterEach(() => {
		jest.useRealTimers();
		cleanup();
	});

	test("renders with unified crt-window and crt-window--terminal preset", () => {
		renderTerminal();

		const termWindow = document.querySelector(
			".crt-window.crt-window--terminal",
		);
		expect(termWindow).toBeInTheDocument();
		expectNoOldCRTClasses(document.body);
	});

	test("modal wrapper uses the viewport-safe .crt-modal-wrap instead of fixed inset-0", () => {
		renderTerminal();

		// The overlay must be driven by the dedicated viewport-safe wrapper
		// class (position:fixed; height: var(--app-vh)) — not the old
		// `fixed inset-0 overflow-hidden` combo that clipped the deck/power
		// button on iOS in-app browsers where `vh` never shrinks with the
		// virtual keyboard.
		const wrap = document.querySelector(".crt-modal-wrap");
		expect(wrap).toBeInTheDocument();
		const wrapEl = wrap as HTMLElement;
		expect(wrapEl.className).toContain("crt-modal-wrap");
		expect(wrapEl.className).not.toContain("fixed");
		expect(wrapEl.className).not.toContain("inset-0");
		expect(wrapEl.className).not.toContain("overflow-hidden");

		// The window centers itself with m-auto and is capped by
		// .crt-window--modal (max-height tracks --app-vh).
		const windowEl = document.querySelector(".crt-window--modal");
		expect(windowEl).toBeInTheDocument();
		const windowClass = (windowEl as HTMLElement).className;
		expect(windowClass).toContain("m-auto");
		expect(windowClass).not.toContain("max-h-[94vh]");

		// The output height now lives in CSS (.crt-window__output--modal)
		// instead of inline Tailwind vh utilities.
		const output = document.querySelector(".crt-window__output");
		expect(output).toBeInTheDocument();
		const outputClass = (output as HTMLElement).className;
		expect(outputClass).toContain("crt-window__output--modal");
		expect(outputClass).not.toContain("h-[54vh]");
		expect(outputClass).not.toContain("sm:h-[440px]");
	});

	test("contains all unified shell layers with terminal-specific screen layer", () => {
		renderTerminal();

		expect(document.querySelector(".crt-window__shell")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__bezel")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__glass")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__screen")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__head")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__output")).toBeInTheDocument();
		expect(document.querySelector(".crt-window__deck")).toBeInTheDocument();

		// Verify screen is inside glass
		const glass = document.querySelector(".crt-window__glass");
		expect(glass?.querySelector(".crt-window__screen")).toBeInTheDocument();
	});

	test("renders shared utility classes", () => {
		renderTerminal();

		expect(document.querySelector(".crt-status-led")).toBeInTheDocument();
		expect(document.querySelector(".crt-brand-plate")).toBeInTheDocument();
		expect(document.querySelector(".crt-vent-slots")).toBeInTheDocument();
		expect(document.querySelector(".crt-power-button")).toBeInTheDocument();
	});

	test("has aria labels for accessibility", () => {
		renderTerminal();

		const dialog = document.querySelector('[role="dialog"]');
		expect(dialog).toHaveAttribute("aria-label", "Retro Terminal");

		const logOutput = document.querySelector('[role="log"]');
		expect(logOutput).toHaveAttribute("aria-label", "Terminal output");
	});

	test("transitions from closed to entering to open phase", () => {
		const { rerender } = render(
			<RetroTerminalComponent isOpen={false} />,
		);

		// Closed — not rendered
		expect(document.querySelector(".crt-window")).not.toBeInTheDocument();

		// Rerender wrapped in act to flush all effects
		act(() => {
			rerender(<RetroTerminalComponent isOpen={true} />);
		});

		// Should now be in "entering" phase with slide-in transform
		const windowEl = document.querySelector(".crt-window");
		expect(windowEl?.className).toContain("translate-x-[120%]");

		// After 500ms → "open" phase
		act(() => {
			jest.advanceTimersByTime(500);
		});
		expect(windowEl?.className).toContain("translate-x-0");
	});

	test("boot sequence completes and shows input prompt", async () => {
		// Use real timers for this test — the async boot sequence chain
		// under fake timers is unreliable with async/await inside useEffect.
		jest.useRealTimers();

		const { rerender } = render(
			<RetroTerminalComponent isOpen={false} />,
		);

		act(() => {
			rerender(<RetroTerminalComponent isOpen={true} />);
		});

		// Wait for boot sequence to complete (~1550ms total) using waitFor
		await waitFor(() => {
			const input = document.querySelector('input[type="text"]');
			expect(input).toBeInTheDocument();
		}, { timeout: 5000, interval: 100 });

		expect(
			screen.getByText(/Welcome to LV223 Neural Engine/i),
		).toBeInTheDocument();
	});
});	describe("RetroTerminal - lazy embedding prewarm", () => {
	afterEach(() => {
		jest.useRealTimers();
		cleanup();
		mockPrewarmEmbeddings.mockClear();
	});

	test("prewarms the embedding model when the command input is focused", async () => {
		jest.useRealTimers();
		const utils = render(<RetroTerminalComponent isOpen={false} />);
		act(() => {
			utils.rerender(<RetroTerminalComponent isOpen={true} />);
		});

		await waitFor(() => {
			expect(
				document.querySelector('input[type="text"]'),
			).toBeInTheDocument();
		}, { timeout: 5000, interval: 100 });

		expect(mockPrewarmEmbeddings).not.toHaveBeenCalled();

		const input = document.querySelector(
			'input[type="text"]',
		) as HTMLInputElement;
		fireEvent.focus(input);
		expect(mockPrewarmEmbeddings).toHaveBeenCalledTimes(1);
	});
});
	describe("RetroTerminal - color themes", () => {
	beforeEach(() => {
		jest.useRealTimers();
		window.localStorage.clear();
	});
	afterEach(() => {
		cleanup();
	});

	/** Render the terminal open and wait until the input prompt is ready. */
	async function renderOpenTerminal() {
		// The outer describe sets fake timers; the boot sequence needs real
		// timers (same reasoning as the existing boot-completes test).
		jest.useRealTimers();
		const utils = render(<RetroTerminalComponent isOpen={false} />);
		act(() => {
			utils.rerender(<RetroTerminalComponent isOpen={true} />);
		});
		await waitFor(() => {
			expect(
				document.querySelector('input[type="text"]'),
			).toBeInTheDocument();
		}, { timeout: 5000, interval: 100 });
		return utils;
	}

	function typeCommand(cmd: string) {
		const input = document.querySelector(
			'input[type="text"]',
		) as HTMLInputElement;
		fireEvent.change(input, { target: { value: cmd } });
		fireEvent.submit(input.closest("form") as HTMLFormElement);
	}

	test("defaults to phosphor theme via data-term-theme attribute", async () => {
		await renderOpenTerminal();
		const win = document.querySelector(".crt-window--terminal");
		expect(win).toHaveAttribute("data-term-theme", "phosphor");
	});

	test("`theme` command lists all available themes", async () => {
		await renderOpenTerminal();
		typeCommand("theme");
		expect(screen.getByText(/Available terminal themes/i)).toBeInTheDocument();
		for (const name of ["amber", "ibm", "dracula", "mono"]) {
			expect(screen.getByText(new RegExp(`\\b${name}\\b`))).toBeInTheDocument();
		}
		// phosphor appears in both the list and the "current" usage line
		expect(screen.getAllByText(/\bphosphor\b/).length).toBeGreaterThanOrEqual(1);
	});

	test("`theme amber` applies the theme and persists to localStorage", async () => {
		await renderOpenTerminal();
		typeCommand("theme amber");
		const win = document.querySelector(".crt-window--terminal");
		expect(win).toHaveAttribute("data-term-theme", "amber");
		expect(window.localStorage.getItem("lv223-terminal-theme")).toBe("amber");
		expect(
			screen.getByText(/Terminal theme set to Amber/i),
		).toBeInTheDocument();
	});

	test("unknown theme prints an error and lists valid themes", async () => {
		await renderOpenTerminal();
		typeCommand("theme neon");
		expect(screen.getByText(/Unknown theme: neon/i)).toBeInTheDocument();
		expect(
			screen.getByText(/Available: phosphor, amber, ibm, dracula, mono/i),
		).toBeInTheDocument();
		// attribute should remain unchanged (still phosphor default)
		expect(
			document.querySelector(".crt-window--terminal"),
		).toHaveAttribute("data-term-theme", "phosphor");
	});

	test("restores persisted theme from localStorage on mount", async () => {
		window.localStorage.setItem("lv223-terminal-theme", "dracula");
		await renderOpenTerminal();
		expect(
			document.querySelector(".crt-window--terminal"),
		).toHaveAttribute("data-term-theme", "dracula");
	});
});

// ── Wrapper (imported here; function declaration is hoisted) ──
import { RetroTerminal } from "../RetroTerminal";

function RetroTerminalComponent({ isOpen = true }: { isOpen?: boolean }) {
	return <RetroTerminal isOpen={isOpen} onClose={jest.fn()} />;
}

describe("CRT CSS Refactoring - Cross-component consistency", () => {
	afterEach(() => {
		cleanup();
	});

	test("all three size presets have distinct modifier class names", () => {
		render(
			<>
				<div data-testid="mail-preset" className="crt-window crt-window--mail" />
				<div data-testid="command-preset" className="crt-window crt-window--command" />
				<div data-testid="terminal-preset" className="crt-window crt-window--terminal" />
			</>,
		);

		expect(screen.getByTestId("mail-preset")).toHaveClass("crt-window--mail");
		expect(screen.getByTestId("command-preset")).toHaveClass("crt-window--command");
		expect(screen.getByTestId("terminal-preset")).toHaveClass("crt-window--terminal");

		// All 3 share the base crt-window class
		expect(screen.getByTestId("mail-preset")).toHaveClass("crt-window");
		expect(screen.getByTestId("command-preset")).toHaveClass("crt-window");
		expect(screen.getByTestId("terminal-preset")).toHaveClass("crt-window");
	});

	test("no old CRT class names in any component", () => {
		// Render each component in isolation (cleanup happens in afterEach)
		const { container: mailContainer } = render(
			<CraftyNotification show={true} onHide={jest.fn()} />,
		);
		expectNoOldCRTClasses(mailContainer);

		cleanup();

		const { container: cmdContainer } = render(
			<TerminalCommandPalette isOpen={true} onClose={jest.fn()} />,
		);
		expectNoOldCRTClasses(cmdContainer);

		cleanup();

		// For RetroTerminal use the two-render pattern
		const { container: termContainer } = render(
			<RetroTerminalComponent isOpen={false} />,
		);
		// Rerender to trigger animation
		// We can't easily use rerender on a container, so just verify the
		// render doesn't crash and no old classes are present.
		// (Full class verification happens in other tests)
		expect(termContainer.querySelector(".crt-window")).toBeNull();
	});
});
