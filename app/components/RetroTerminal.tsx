"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import {
	MODEL_DISPLAY_NAME,
	useWebLLM,
} from "@/context/WebLLMContext";
import {
	BOOT_SEQUENCE,
	MAX_LINES,
	TERMINAL_THEME_STORAGE_KEY,
	TERMINAL_THEMES,
	WELCOME_ART_LINES,
	getStoredTerminalTheme,
} from "./retro-terminal/data";
import { TerminalShell } from "./retro-terminal/TerminalShell";
import { useTerminalCommands } from "./retro-terminal/useTerminalCommands";
import type { SearchResult, RetroTerminalProps, TerminalLine } from "./retro-terminal/types";

export function RetroTerminal({ isOpen, onClose, variant = "modal", active = false }: RetroTerminalProps) {
	const [lines, setLinesInternal] = useState<TerminalLine[]>([]);
	const setLines = useCallback(
		(update: TerminalLine[] | ((prev: TerminalLine[]) => TerminalLine[])) => {
			setLinesInternal((prev) => {
				const next = typeof update === "function" ? update(prev) : update;
				return next.length > MAX_LINES ? next.slice(next.length - MAX_LINES) : next;
			});
		},
		[],
	);
	const [input, setInput] = useState("");
	const [history, setHistory] = useState<string[]>([]);
	const [historyIndex, setHistoryIndex] = useState(-1);
	const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
	const [currentPath, setCurrentPath] = useState("/");
	const [isBooting, setIsBooting] = useState(false);
	const [showInput, setShowInput] = useState(false);
	const inputRef = useRef<HTMLInputElement>(null);
	const terminalRef = useRef<HTMLDivElement>(null);

	const {
		isSupported,
		isMobileDevice,
		isLoading,
		progress,
		progressText,
		isModelLoaded,
		error: llmError,
		loadModel,
		unloadModel,
		stopGeneration,
		prewarmEmbeddings,
		chatWithSiteContext,
	} = useWebLLM();

	// Lazily prewarm the site-content embedding model once the chat input is
	// actually focused — it no longer loads on every page (only /memories' CLIP
	// model does). Desktop only: on phones it would add a second large memory
	// spike alongside the WebGPU LLM.
	const handleInputFocus = useCallback(() => {
		if (isMobileDevice) return;
		prewarmEmbeddings?.();
	}, [isMobileDevice, prewarmEmbeddings]);

	const [isAiMode, setIsAiMode] = useState(false);
	const [isGenerating, setIsGenerating] = useState(false);
	const aiSessionHistory = useRef<{ role: string; content: string }[]>([]);

	// ── Token batching for streaming AI responses ────────────────
	// Accumulates tokens in a ref and flushes to React state at ~60 fps,
	// preventing thousands of rapid setLines calls that crush mobile Safari.
	const batcherRef = useRef<{
		buffer: string;
		timer: ReturnType<typeof requestAnimationFrame> | null;
	}>({ buffer: "", timer: null });

	// Mirrors whether a generation turn is active. Gates batchedAppendToken so
	// late tokens after an abort/close are dropped instead of streaming into a
	// closed terminal. Written by the command layer (runAiQuery / abort).
	const generationActiveRef = useRef(false);

	// Cancel any pending rAF flush without touching buffered content state.
	const cancelPendingFlush = useCallback(() => {
		const b = batcherRef.current;
		if (b.timer !== null) {
			cancelAnimationFrame(b.timer);
			b.timer = null;
		}
		b.buffer = "";
	}, []);

	// Call this from the onToken callback instead of directly updating lines.
	const batchedAppendToken = useCallback(
		(token: string) => {
			if (!generationActiveRef.current) return;
			const b = batcherRef.current;
			b.buffer += token;
			if (b.timer === null) {
				b.timer = requestAnimationFrame(() => {
					const chunk = b.buffer;
					b.buffer = "";
					b.timer = null;
					if (!chunk) return;
					setLines((prev) => {
						const copy = [...prev];
						if (copy.length > 0 && copy[copy.length - 1].type === "output") {
							copy[copy.length - 1] = {
								...copy[copy.length - 1],
								content: copy[copy.length - 1].content + chunk,
							};
						}
						return copy;
					});
				});
			}
		},
		[setLines],
	);

	// Clean up batcher on unmount
	useEffect(() => {
		const b = batcherRef.current;
		return () => {
			if (b.timer !== null) cancelAnimationFrame(b.timer);
		};
	}, []);

	// Boot-cycle guard. Previously the boot sequence was keyed on
	// `lines.length === 0`, which broke if a late stream (or any leftover
	// line) appended after the close-reset: the next open then skipped boot.
	// Now boot runs exactly once per open cycle, tracked by ref.
	const hasBootedRef = useRef(false);

	// Terminal color theme (persisted to localStorage)
	const [terminalTheme, setTerminalTheme] = useState<string>(() =>
		getStoredTerminalTheme(),
	);
	const applyTerminalTheme = useCallback((name: string) => {
		setTerminalTheme(name);
		if (typeof window !== "undefined") {
			window.localStorage.setItem(TERMINAL_THEME_STORAGE_KEY, name);
			if (typeof console !== "undefined") console.log("THEME_SET", name);
		}
	}, []);

	// Real-time retro progress bar for model loading
	useEffect(() => {
		if (isLoading) {
			const barLength = 20;
			const filledLength = Math.round((progress / 100) * barLength);
			const bar =
				"█".repeat(filledLength) + "░".repeat(barLength - filledLength);
			const content = `[AI] Progress: [${bar}] ${progress}% - ${progressText}`;

			setLines((prev) => {
				const copy = [...prev];
				const lastLine = copy[copy.length - 1];
				if (lastLine && lastLine.content.startsWith("[AI] Progress:")) {
					copy[copy.length - 1] = {
						type: "system",
						content,
						color: "#06b6d4",
					};
				} else {
					copy.push({ type: "system", content, color: "#06b6d4" });
				}
				return copy;
			});
		}
	}, [isLoading, progress, progressText, setLines]);

	// Automatically enter AI interactive mode when loaded
	const prevIsLoading = useRef(isLoading);
	useEffect(() => {
		if (prevIsLoading.current && !isLoading) {
			if (llmError) {
				setLines((prev) => [
					...prev,
					{
						type: "error",
						content: `[AI] Error loading model: ${llmError}`,
					},
				]);
			} else if (isModelLoaded) {
				setLines((prev) => [
					...prev,
					{
						type: "system",
						content: `[AI] ${MODEL_DISPLAY_NAME} successfully loaded!`,
						color: "#059669",
					},
					{
						type: "system",
						content:
							"Entering AI Interactive Mode. Type your message below. Type 'exit' to quit.",
					},
					{ type: "system", content: "" },
				]);
				setIsAiMode(true);
			}
		}
		prevIsLoading.current = isLoading;
	}, [isLoading, isModelLoaded, llmError, setLines]);

	// Slide animation state (matches CraftyNotification's toast style)
	const [animPhase, setAnimPhase] = useState<
		"closed" | "entering" | "open" | "exiting"
	>("closed");
	const prevIsOpen = useRef(isOpen);

	// Track one-shot inline initialization so we don't add animPhase to deps
	const inlineInitRef = useRef(false);

	useEffect(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;

		// Inline variant: immediately transition to "open" so the boot sequence fires
		if (variant === "inline" && isOpen && !inlineInitRef.current) {
			inlineInitRef.current = true;
			setAnimPhase("open");
			prevIsOpen.current = true;
			return;
		}

		if (isOpen && !prevIsOpen.current) {
			setAnimPhase("entering");
			timer = setTimeout(() => setAnimPhase("open"), 500);
		} else if (!isOpen && prevIsOpen.current) {
			setAnimPhase("exiting");
			timer = setTimeout(() => setAnimPhase("closed"), 500);
		}

		prevIsOpen.current = isOpen;
		return () => {
			if (timer !== undefined) clearTimeout(timer);
		};
	}, [isOpen, variant]);

	// Abort controller for boot sequence cancellation
	const bootAbortRef = useRef<AbortController | null>(null);

	// Reset terminal state when fully closed. Keyed on animPhase + the lines
	// snapshot so a re-open after close always starts from a blank screen.
	useEffect(() => {
		if (animPhase !== "closed") return;
		hasBootedRef.current = false;
		if (lines.length > 0) {
			setLines([]);
			setShowInput(false);
			setIsBooting(false);
		}
	}, [animPhase, lines.length, setLines]);

	// Initialize welcome message with animation
	useEffect(() => {
		// Only boot when fully open and not already booted this cycle
		if (animPhase !== "open") return;
		if (hasBootedRef.current || isBooting) return;

		// Create abort controller for this boot sequence
		const abortController = new AbortController();
		bootAbortRef.current = abortController;

		const runBootSequence = async () => {
			// Check if aborted before starting
			if (abortController.signal.aborted) return;

			setIsBooting(true);
			setShowInput(false);

			// Add initial boot lines
			const bootLines: TerminalLine[] = [];

			// Phase 1: Boot messages with typewriter effect
			for (let i = 0; i < BOOT_SEQUENCE.length; i++) {
				const boot = BOOT_SEQUENCE[i];
				await new Promise((resolve) => setTimeout(resolve, boot.delay));

				if (abortController.signal.aborted) return;

				bootLines.push({
					type: "boot",
					content: `[${new Date().toLocaleTimeString()}] ${boot.content}`,
					isAnimated: true,
				});
				setLines([...bootLines]);
			}

			// Phase 2: Pause before ASCII art
			await new Promise((resolve) => setTimeout(resolve, 200));
			if (abortController.signal.aborted) return;

			// Phase 3: Add ASCII art lines with matrix decode effect
			const artLines: TerminalLine[] = [...bootLines];

			for (const line of WELCOME_ART_LINES) {
				artLines.push({
					type: "system",
					content: line.text,
					color: line.color,
					isAnimated: true,
					isArt: true,
				});
				setLines([...artLines]);

				// Wait for React to render the new line
				await new Promise((resolve) => setTimeout(resolve, 50));
				if (abortController.signal.aborted) return;

				// Phosphor persistence flash: briefly overshoot brightness on the
				// newly painted line, then let it decay to the neon-glow baseline.
				// Uses direct style manipulation (not className) to avoid React
				// reconciliation wiping out the flash class.
				if (terminalRef.current) {
					const artElements = terminalRef.current.querySelectorAll('[data-art="true"]');
					const lastArtEl = artElements[artElements.length - 1] as HTMLElement | null;
					if (lastArtEl) {
						lastArtEl.style.transition = 'filter 0.5s ease-out';
						lastArtEl.style.filter = 'brightness(1.6) saturate(1.4)';
						// Double rAF: first frame paints the bright overshoot, second
						// frame clears the inline filter to trigger the decay transition
						// back to the neon-glow computed value.
						requestAnimationFrame(() => {
							requestAnimationFrame(() => {
								if (!lastArtEl) return;
								lastArtEl.style.filter = '';
								setTimeout(() => {
									if (lastArtEl) lastArtEl.style.transition = '';
								}, 550);
							});
						});
					}
				}

				await new Promise((resolve) => setTimeout(resolve, 50));
			}

			// Phase 4: System ready message
			await new Promise((resolve) => setTimeout(resolve, 150));
			if (abortController.signal.aborted) return;

			const hasWebGPU =
				typeof window !== "undefined" && "gpu" in navigator;

			const finalLines: TerminalLine[] = [
				...artLines,
				{ type: "system", content: "" },
				{
					type: "system",
					content: "Welcome to USCSS Prometheus — MU-TH-UR 6000 Mainframe",
					color: "#059669",
				},
				{
					type: "system",
					content: 'Type "help" for available commands.',
				},
				{ type: "system", content: "" },
				hasWebGPU
					? {
							type: "system" as const,
							content:
								"⚡ WebGPU detected. Browser-based AI is enabled! Type 'ai' to chat.",
							color: "#06b6d4",
						}
					: {
							type: "system" as const,
							content:
								"⚠ WebGPU not detected. Browser-based AI is unavailable.",
							color: "#f59e0b",
						},
				{ type: "system", content: "" },
			];

			setLines(finalLines);

			// Show input after a brief delay
			await new Promise((resolve) => setTimeout(resolve, 100));
			if (abortController.signal.aborted) return;
			setShowInput(true);

			// Drop the user straight into AI Interactive Mode when the model is
			// already loaded (no download involved). Auto-LOADING the model on
			// boot was removed in the "new ui" redesign — the 350MB download
			// only happens on an explicit `ai` / `ai load`.
			if (isSupported && isModelLoaded) {
				setIsAiMode(true);
				setLines((prev) => [
					...prev,
					{ type: "system", content: "" },
					{
						type: "system",
						content: `Entering AI Interactive Mode with ${MODEL_DISPLAY_NAME}.`,
					},
					{
						type: "system",
						content: "Type 'exit' to return to CLI.",
					},
					{ type: "system", content: "" },
				]);
			}
		};

		runBootSequence().finally(() => {
			setIsBooting(false);
			// Boot counts as complete only when not aborted (e.g. terminal
			// closed mid-sequence); an aborted boot must run again on reopen.
			if (!abortController.signal.aborted) {
				hasBootedRef.current = true;
			}
		});
	}, [animPhase, isBooting, isSupported, isModelLoaded, isLoading, loadModel, setLines]);

	// Auto-scroll to bottom. Also re-pins when the output box resizes — e.g.
	// the keyboard opens/closes and --app-vh changes the output height — so
	// the newest line stays visible mid-conversation.
	useEffect(() => {
		const el = terminalRef.current;
		if (!el) return;

		el.scrollTop = el.scrollHeight;

		// Guard for jsdom (no ResizeObserver in the test environment).
		if (typeof ResizeObserver === "undefined") return;

		const observer = new ResizeObserver(() => {
			el.scrollTop = el.scrollHeight;
		});
		observer.observe(el);
		return () => observer.disconnect();
	}, [lines]);

	// Focus input when opened. Skipped on mobile: auto-focus pops the virtual
	// keyboard immediately (even during boot) and, in iOS in-app browsers,
	// leaves the page panned/desynced after dismissal. Users focus by tapping.
	useEffect(() => {
		if (animPhase !== "closed" && inputRef.current && !isMobileDevice) {
			inputRef.current.focus();
		}
	}, [animPhase, isMobileDevice]);

	const { executeCommand, abortGeneration } = useTerminalCommands({
		isAiMode,
		isGenerating,
		isModelLoaded,
		isSupported,
		isLoading,
		searchResults,
		currentPath,
		terminalTheme,
		setLines,
		setIsAiMode,
		setIsGenerating,
		setSearchResults,
		setCurrentPath,
		setHistory,
		setHistoryIndex,
		onClose,
		loadModel,
		unloadModel,
		stopGeneration,
		cancelPendingFlush,
		generationActiveRef,
		chatWithSiteContext,
		aiSessionHistory,
		batchedAppendToken,
		applyTerminalTheme,
	});

	// Handle keyboard shortcuts: Escape stops an in-flight generation first
	// (a second press closes); when idle it closes immediately.
	useEffect(() => {
		const handleKeyDown = (e: KeyboardEvent) => {
			if (animPhase === "closed") return;

			if (e.key === "Escape") {
				if (isGenerating) {
					e.preventDefault();
					abortGeneration();
					return;
				}
				onClose();
			}
		};

		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [animPhase, isGenerating, abortGeneration, onClose]);

	// Close is the "power off" path: any in-flight generation is aborted and
	// fully cleaned up (history popped, batch cancelled, lock released) so a
	// reopen never shows a half-finished turn.
	const handleClose = useCallback(() => {
		if (isGenerating) abortGeneration();
		onClose();
	}, [isGenerating, abortGeneration, onClose]);

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		executeCommand(input);
		setInput("");
	};

	const handleKeyDown = (e: React.KeyboardEvent) => {
		if (e.key === "ArrowUp") {
			e.preventDefault();
			if (historyIndex < history.length - 1) {
				const newIndex = historyIndex + 1;
				setHistoryIndex(newIndex);
				setInput(history[history.length - 1 - newIndex] || "");
			}
		} else if (e.key === "ArrowDown") {
			e.preventDefault();
			if (historyIndex > 0) {
				const newIndex = historyIndex - 1;
				setHistoryIndex(newIndex);
				setInput(history[history.length - 1 - newIndex] || "");
			} else if (historyIndex === 0) {
				setHistoryIndex(-1);
				setInput("");
			}
		}
	};

	if (variant === "modal" && animPhase === "closed") return null;

	const backdropOpacity =
		animPhase === "entering" || animPhase === "exiting"
			? "opacity-0"
			: "opacity-100";

	const slideTransform =
		variant === "inline"
			? "translate-x-0 scale-100"
			: animPhase === "entering"
				? "translate-x-[120%] scale-90 opacity-0"
				: animPhase === "exiting"
					? "translate-x-[120%] scale-90 opacity-0"
					: "translate-x-0 scale-100 opacity-100";

	// ── Modal wrapper ─────────────────────────────────────────────
	// `crt-modal-wrap` is position:fixed with its height driven by `--app-vh`
	// (visible viewport, keyboard-aware) instead of `inset-0` — on iOS
	// in-app browsers `100vh` is the large viewport and never shrinks with the
	// keyboard, which clipped the deck/power button below the fold. It is also
	// scrollable (not overflow-hidden) with `m-auto` centering on the window,
	// so the bottom is always reachable even if a sizing edge case slips
	// through.
	if (variant === "modal") {
		return (
			<div className="crt-modal-wrap z-50 flex">
				{/* Backdrop */}
				<div
					className={`absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(19,36,28,0.68),rgba(0,0,0,0.76)_58%,rgba(0,0,0,0.94))] ${
						isGenerating && isMobileDevice ? '' : 'backdrop-blur-md'
					} transition-all duration-500 ${backdropOpacity}`}
					onClick={handleClose}
					aria-hidden="true"
				/>

				<div
					className={`crt-window crt-window--terminal crt-window--modal relative m-auto w-full max-w-[min(94vw,920px)] transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${slideTransform} ${
						isGenerating ? 'crt-window--generating' : ''
					}`}
					data-term-theme={terminalTheme}
					role="dialog"
					aria-modal="true"
					aria-label="Retro Terminal"
				>
					<TerminalShell
						lines={lines}
						showInput={showInput}
						isAiMode={isAiMode}
						input={input}
						setInput={setInput}
						isGenerating={isGenerating}
						isLoading={isLoading}
						handleSubmit={handleSubmit}
						handleKeyDown={handleKeyDown}
						inputRef={inputRef}
						terminalRef={terminalRef}
						onClose={handleClose}
						terminalTheme={terminalTheme}
						onInputFocus={handleInputFocus}
						active={active}
					/>
				</div>
			</div>
		);
	}

	// ── Inline variant (no overlay, no backdrop) ───────────────────
	return (
		<div
			className="crt-window crt-window--terminal relative w-full max-w-full"
			data-term-theme={terminalTheme}
			aria-label="Retro Terminal"
		>
			<TerminalShell
				lines={lines}
				showInput={showInput}
				isAiMode={isAiMode}
				input={input}
				setInput={setInput}
				isGenerating={isGenerating}
				isLoading={isLoading}
				handleSubmit={handleSubmit}
				handleKeyDown={handleKeyDown}
				inputRef={inputRef}
				terminalRef={terminalRef}
				onClose={handleClose}
				terminalTheme={terminalTheme}
				onInputFocus={handleInputFocus}
				active={active}
				inline
			/>
		</div>
	);
}
