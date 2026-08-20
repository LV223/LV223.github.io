"use client";

import { useState, useEffect, Suspense, lazy } from "react";
import { WebLLMProvider } from "@/context/WebLLMContext";
import { useVisualViewportHeight } from "@/hooks/useVisualViewportHeight";

const RetroDesktop = lazy(() => import("@/components/RetroDesktop").then(m => ({ default: m.RetroDesktop })));
const TerminalCommandPalette = lazy(() => import("./TerminalCommandPalette").then(m => ({ default: m.TerminalCommandPalette })));
const RetroTerminal = lazy(() => import("./RetroTerminal").then(m => ({ default: m.RetroTerminal })));

export function ClientLayout({ children }: { children: React.ReactNode }) {
	// Keeps `--app-vh` (visible viewport height, keyboard-aware) in sync so
	// the CRT terminal modal sizes itself correctly in iOS in-app browsers.
	useVisualViewportHeight();

	const [showCommandPalette, setShowCommandPalette] = useState(false);
	const [showTerminal, setShowTerminal] = useState(false);
	const [isMobile, setIsMobile] = useState(false);

	// Touch devices don't get the CRT terminal at all — the hero shows a
	// static Mac visual instead. Computed once at mount.
	useEffect(() => {
		const mq = window.matchMedia("(pointer: coarse)");
		const update = () => setIsMobile(mq.matches);
		update();
		mq.addEventListener("change", update);
		return () => mq.removeEventListener("change", update);
	}, []);

	// Global cmd+k keyboard shortcut - available on all pages
	useEffect(() => {
		const handleKeyDown = (e: KeyboardEvent) => {
			// Check for Cmd+K (Mac) or Ctrl+K (Windows/Linux)
			if ((e.metaKey || e.ctrlKey) && e.key === "k") {
				e.preventDefault();
				setShowCommandPalette((prev) => !prev);
			}
		};

		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, []);

	// Listen for custom event to open retro terminal from homepage clicks.
	// Ignored on touch devices — the terminal is disabled on mobile.
	useEffect(() => {
		if (isMobile) return;
		const handleOpenTerminal = () => {
			setShowTerminal(true);
		};

		window.addEventListener("open-retro-terminal", handleOpenTerminal);
		return () =>
			window.removeEventListener(
				"open-retro-terminal",
				handleOpenTerminal,
			);
	}, [isMobile]);

	// Handle help command - opens retro terminal
	const handleHelp = () => {
		setShowCommandPalette(false);
		window.dispatchEvent(new CustomEvent("open-retro-terminal"));
	};

	const handleClose = () => {
		window.location.href = "/";
	};

	const handleMinimize = () => {
		console.log("Window minimized");
	};

	return (
		<WebLLMProvider>
			<Suspense fallback={null}>
				<RetroDesktop onClose={handleClose} onMinimize={handleMinimize}>
					{children}
				</RetroDesktop>
			</Suspense>
			<Suspense fallback={null}>
				<TerminalCommandPalette
					isOpen={showCommandPalette}
					onClose={() => setShowCommandPalette(false)}
					onHelp={handleHelp}
				/>
			</Suspense>
			<Suspense fallback={null}>
				<RetroTerminal
					isOpen={showTerminal}
					onClose={() => setShowTerminal(false)}
				/>
			</Suspense>
		</WebLLMProvider>
	);
}
