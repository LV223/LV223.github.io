"use client";

import { useEffect } from "react";

/**
 * Keeps the CSS custom property `--app-vh` in sync with the *visible*
 * viewport height — the area the user can actually see, excluding any
 * on-screen keyboard.
 *
 * Why this is needed: iOS WKWebView, including the in-app browsers used by
 * Instagram and X/Twitter, resolves `vh` against the *large* viewport
 * (toolbars fully retracted) and never shrinks it when the virtual keyboard
 * opens — the keyboard is an overlay. So `100vh` stays tall while the visible
 * area shrinks, leaving fixed overlays (like the CRT terminal modal) too tall
 * for what's on screen, with their bottom edge (the deck / power button)
 * hidden beneath the keyboard or behind the app's own bars.
 *
 * Listening to `window.visualViewport.resize` gives us the real visible
 * height, which we expose to CSS as `--app-vh` (px). Layout can then size
 * itself with `calc(var(--app-vh) * <ratio>)`, falling back to a plain `vh`
 * in the cascade until the hook has run.
 */
export function useVisualViewportHeight(): void {
	useEffect(() => {
		const docEl = document.documentElement;

		const update = () => {
			const vv = window.visualViewport;
			const height = vv ? vv.height : window.innerHeight;
			docEl.style.setProperty("--app-vh", `${Math.round(height)}px`);
		};

		update();

		const vv = window.visualViewport;
		vv?.addEventListener("resize", update);
		window.addEventListener("resize", update);
		window.addEventListener("orientationchange", update);

		return () => {
			vv?.removeEventListener("resize", update);
			window.removeEventListener("resize", update);
			window.removeEventListener("orientationchange", update);
			docEl.style.removeProperty("--app-vh");
		};
	}, []);
}
