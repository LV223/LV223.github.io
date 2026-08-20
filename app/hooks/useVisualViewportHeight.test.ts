import { act, renderHook } from "@testing-library/react";
import { useVisualViewportHeight } from "./useVisualViewportHeight";

/** jsdom doesn't implement window.visualViewport — install a mock with a
 *  mutable height so we can simulate the keyboard opening/closing. */
function mockVisualViewport(initialHeight: number) {
	const state = { height: initialHeight };
	const listeners: Record<string, (() => void)[]> = {};

	const vv = {
		get height() {
			return state.height;
		},
		addEventListener: jest.fn((type: string, cb: () => void) => {
			(listeners[type] ??= []).push(cb);
		}),
		removeEventListener: jest.fn((type: string, cb: () => void) => {
			listeners[type] = (listeners[type] ?? []).filter((l) => l !== cb);
		}),
	};

	Object.defineProperty(window, "visualViewport", {
		configurable: true,
		value: vv,
	});

	return {
		listeners,
		setHeight: (h: number) => {
			state.height = h;
		},
	};
}

describe("useVisualViewportHeight", () => {
	afterEach(() => {
		delete (window as { visualViewport?: unknown }).visualViewport;
		document.documentElement.style.removeProperty("--app-vh");
	});

	it("sets --app-vh from the visual viewport height on mount", () => {
		mockVisualViewport(600);
		renderHook(() => useVisualViewportHeight());
		expect(document.documentElement.style.getPropertyValue("--app-vh")).toBe(
			"600px",
		);
	});

	it("updates --app-vh when the visual viewport resizes (e.g. keyboard opens)", () => {
		const { listeners, setHeight } = mockVisualViewport(800);
		renderHook(() => useVisualViewportHeight());
		expect(document.documentElement.style.getPropertyValue("--app-vh")).toBe(
			"800px",
		);

		act(() => {
			setHeight(450); // keyboard slides up
			(listeners.resize ?? []).forEach((cb) => cb());
		});

		expect(document.documentElement.style.getPropertyValue("--app-vh")).toBe(
			"450px",
		);

		act(() => {
			setHeight(800); // keyboard dismissed
			(listeners.resize ?? []).forEach((cb) => cb());
		});

		expect(document.documentElement.style.getPropertyValue("--app-vh")).toBe(
			"800px",
		);
	});

	it("falls back to window.innerHeight when visualViewport is unavailable", () => {
		Object.defineProperty(window, "innerHeight", {
			configurable: true,
			writable: true,
			value: 700,
		});
		renderHook(() => useVisualViewportHeight());
		expect(document.documentElement.style.getPropertyValue("--app-vh")).toBe(
			"700px",
		);
	});

	it("removes the CSS variable and listeners on unmount", () => {
		const { listeners } = mockVisualViewport(600);
		const { unmount } = renderHook(() => useVisualViewportHeight());
		expect(document.documentElement.style.getPropertyValue("--app-vh")).toBe(
			"600px",
		);

		unmount();

		expect(document.documentElement.style.getPropertyValue("--app-vh")).toBe("");
		expect(listeners.resize).toHaveLength(0);
	});
});
