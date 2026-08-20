"use client";

import { useState, useEffect, useRef, ReactNode } from "react";
import { usePathname } from "next/navigation";

type Phase = "idle" | "exiting" | "entering";

/**
 * PageTransition wraps page content and animates between routes.
 *
 * Animation sequence:
 *   1. Route changes → CRT power-off wipe overlay appears immediately,
 *      old content slides up & out (300ms)
 *   2. Content swaps → CRT power-on wipe overlay, new content slides up & in (300ms)
 *   3. CRT animation fades out naturally via keyframes (400ms total)
 *
 * Total transition: ~700ms
 */
export function PageTransition({ children }: { children: ReactNode }) {
	const pathname = usePathname();
	const [phase, setPhase] = useState<Phase>("idle");
	const [displayChildren, setDisplayChildren] = useState(children);
	const [showWipe, setShowWipe] = useState(false);
	const prevPathname = useRef(pathname);
	const isFirstRender = useRef(true);

	const EXIT_MS = 300;
	const ENTER_MS = 300;
	const CRT_DURATION_MS = 400;

	// Detect route changes
	useEffect(() => {
		if (isFirstRender.current) {
			isFirstRender.current = false;
			prevPathname.current = pathname;
			setDisplayChildren(children);
			return;
		}

		if (pathname !== prevPathname.current) {
			prevPathname.current = pathname;
			setShowWipe(true);
			setPhase("exiting");
		}
	}, [pathname, children]);

	// Orchestrate the exit → enter → idle sequence
	useEffect(() => {
		if (phase === "exiting") {
			// End exit: swap content, start enter
			const swapTimer = setTimeout(() => {
				setDisplayChildren(children);
				setPhase("entering");
			}, EXIT_MS);

			return () => {
				clearTimeout(swapTimer);
			};
		}

		if (phase === "entering") {
			// End enter: hide wipe after CRT animation completes, back to idle
			const doneTimer = setTimeout(() => {
				setShowWipe(false);
				setPhase("idle");
			}, CRT_DURATION_MS);

			return () => {
				clearTimeout(doneTimer);
			};
		}
	}, [phase, children]);

	return (
		<div className="relative w-full">
			{/* CRT wipe overlay - appears briefly between route changes */}
			<div
				className={`pointer-events-none fixed inset-0 z-50 ${
					showWipe ? "opacity-100" : "opacity-0"
				}`}
				aria-hidden="true"
			>
				{/* Black background */}
				<div className="absolute inset-0 bg-black" />

				{/* Intensified scanlines */}
				<div className="screen-scanlines absolute inset-0 z-10 opacity-70" />

				{/* CRT horizontal wipe bar */}
				<div
					className={`absolute inset-0 z-20 ${
						phase === "exiting"
							? "animate-[crt-power-off_400ms_ease-in-out_both]"
							: phase === "entering"
								? "animate-[crt-power-on_400ms_ease-in-out_both]"
								: ""
					}`}
				>
					{/* Glow streak across the wipe line */}
					<div className="absolute left-0 right-0 top-1/2 h-1 -translate-y-1/2 bg-gradient-to-r from-transparent via-purple-400/60 to-transparent blur-md" />
				</div>

				{/* Center brightness flash */}
				<div className="absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full bg-purple-400/20 blur-3xl" />
			</div>

			{/* Animated content */}
			<div
				className={`w-full ${
					phase === "exiting"
						? "animate-[page-exit_300ms_ease-in-out_both]"
						: phase === "entering"
							? "animate-[page-enter_300ms_ease-out_both]"
							: ""
				}`}
			>
				{displayChildren}
			</div>
		</div>
	);
}
