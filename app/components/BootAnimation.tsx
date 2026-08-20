"use client";

import { useLayoutEffect, useState } from "react";

/**
 * Module-level flag: persists across SPA navigations (Next.js keeps modules),
 * but resets on full page reloads. Ensures the boot animation only plays
 * on initial load, not on subsequent route changes.
 */
let hasBootedGlobally = false;

/**
 * BootAnimation plays a CRT screen turn-on effect once on initial page load.
 *
 * Animation sequence:
 *   1. CRT power-on horizontal wipe (bars open from center, brightness surge)
 *   2. Scanlines and glow warm-up (fade in with brightness settling)
 *   3. Brief CRT flicker stabilization
 *   4. Overlay fades out to reveal content (total ~1.1s)
 *
 * Uses useLayoutEffect to prevent a flash of content on SPA navigations
 * (the overlay is hidden before the browser paints if already booted).
 */
export function BootAnimation() {
	const [phase, setPhase] = useState<"visible" | "fading" | "hidden">(
		"visible",
	);

	useLayoutEffect(() => {
		// SPA navigation: hide immediately, no animation
		if (hasBootedGlobally) {
			setPhase("hidden");
			return;
		}

		// First visit: play boot animation
		hasBootedGlobally = true;

		// Start fade-out after power-on + warm-up animations settle
		const fadeTimer = setTimeout(() => setPhase("fading"), 700);
		// Remove from DOM after CSS transition completes
		const hideTimer = setTimeout(() => setPhase("hidden"), 1100);
		return () => {
			clearTimeout(fadeTimer);
			clearTimeout(hideTimer);
		};
	}, []);

	if (phase === "hidden") return null;

	return (
		<div
			className={`fixed inset-0 z-[100] transition-opacity duration-[400ms] ${
				phase === "fading" ? "opacity-0" : "opacity-100"
			}`}
			aria-hidden="true"
		>
			{/* Black background */}
			<div className="absolute inset-0 bg-black" />

			{/* CRT power-on: horizontal bars open with brightness surge */}
			<div className="absolute inset-0 animate-[crt-power-on_600ms_ease-in-out_both]">
				{/* Light streak across the wipe line */}
				<div className="absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 bg-gradient-to-r from-transparent via-purple-400/60 to-transparent blur-lg" />
			</div>

			{/* CRT warm-up: scanlines and glow fade in */}
			<div className="absolute inset-0 animate-[crt-warm-up_700ms_ease-out_both]">
				<div className="screen-scanlines absolute inset-0 opacity-[0.12]" />
				<div className="absolute -inset-4 bg-gradient-to-r from-purple-500/20 via-transparent to-cyan-500/20 opacity-60 blur-3xl" />
			</div>

			{/* CRT flicker (very subtle luminance flutter) */}
			<div className="crt-flicker absolute inset-0" />
		</div>
	);
}
