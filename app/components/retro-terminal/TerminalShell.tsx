import { useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import type { TerminalLine } from "./types";

interface TerminalShellProps {
	lines: TerminalLine[];
	showInput: boolean;
	isAiMode: boolean;
	input: string;
	setInput: (v: string) => void;
	isGenerating: boolean;
	isLoading: boolean;
	handleSubmit: (e: React.FormEvent) => void;
	handleKeyDown: (e: React.KeyboardEvent) => void;
	inputRef: React.RefObject<HTMLInputElement>;
	terminalRef: React.RefObject<HTMLDivElement>;
	onClose: () => void;
	terminalTheme: string;
	/** Called when the command input receives focus (used to lazily prewarm the
	 * site-content embedding model instead of loading it on every page). */
	onInputFocus?: () => void;
	/** When true, uses more compact sizing suitable for embedding in page content. */
	inline?: boolean;
	/** When true, renders the power button with an active (green) state. */
	active?: boolean;
}

export function TerminalShell({
	lines,
	showInput,
	isAiMode,
	input,
	setInput,
	isGenerating,
	isLoading,
	handleSubmit,
	handleKeyDown,
	inputRef,
	terminalRef,
	onClose,
	terminalTheme,
	onInputFocus,
	inline = false,
	active = false,
}: TerminalShellProps) {
	const router = useRouter();
	const powerBtnRef = useRef<HTMLButtonElement>(null);

	// Button is red during boot, green after everything is loaded
	const buttonReady = showInput && active;

	// ── CRT power button tactile click: sound + spring animation ──
	const audioCtxRef = useRef<AudioContext | null>(null);

	const handlePowerClick = useCallback(() => {
		// Play tactile click sound via Web Audio API (lazy AudioContext)
		try {
			if (!audioCtxRef.current) {
				audioCtxRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
			}
			const audioCtx = audioCtxRef.current;
			if (audioCtx.state === "suspended") audioCtx.resume();

			// Short tick: two very brief sine blips for a tactile "click" feel
			const osc = audioCtx.createOscillator();
			const gain = audioCtx.createGain();
			osc.connect(gain);
			gain.connect(audioCtx.destination);

			osc.frequency.setValueAtTime(1200, audioCtx.currentTime);
			osc.type = "sine";
			gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
			gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.03);

			osc.start(audioCtx.currentTime);
			osc.stop(audioCtx.currentTime + 0.03);

			// Second blip (slightly lower, for mechanical spring feel)
			const osc2 = audioCtx.createOscillator();
			const gain2 = audioCtx.createGain();
			osc2.connect(gain2);
			gain2.connect(audioCtx.destination);
			osc2.frequency.setValueAtTime(800, audioCtx.currentTime + 0.025);
			osc2.type = "sine";
			gain2.gain.setValueAtTime(0.05, audioCtx.currentTime + 0.025);
			gain2.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.07);
			osc2.start(audioCtx.currentTime + 0.025);
			osc2.stop(audioCtx.currentTime + 0.07);
		} catch {
			// Audio not available — no-op
		}

		// Spring-bounce animation on the button element
		if (powerBtnRef.current) {
			powerBtnRef.current.style.animation = "none";
			// Force reflow to restart animation
			void powerBtnRef.current.offsetWidth;
			powerBtnRef.current.style.animation = "crt-power-click 280ms cubic-bezier(0.34, 1.56, 0.64, 1) forwards";
			// Clean up after animation completes
			setTimeout(() => {
				if (powerBtnRef.current) {
					powerBtnRef.current.style.animation = "";
				}
			}, 300);
		}

		onClose();
	}, [onClose]);

	// Boot lines: dim/pulse while loading, bright/steady when ready
	const bootLineClass = showInput
		? "font-mono text-[10px] text-[#a9ffbf]"
		: "animate-pulse font-mono text-[10px] text-[#4a9a5e] opacity-70";
	const bootLineShadow = showInput
		? "0 0 10px rgba(169,255,191,0.7), 0 0 24px rgba(121,255,154,0.3)"
		: "0 0 6px rgba(121,255,154,0.35), 0 0 14px rgba(121,255,154,0.12)";

	// Art lines: neon glow breathing effect while loading,
	// then snap bright and steady when ready
	const artLineClass = showInput ? "" : "animate-neon-glow";

	function renderContentWithLinks(text: string) {
		const linkRe = /\/(?:context|apps|books|movies|memories)(?:\/[a-z0-9][a-z0-9-]*)?/gi;
		const parts: { text: string; href?: string }[] = [];
		let lastIndex = 0;
		let match: RegExpExecArray | null;

		while ((match = linkRe.exec(text)) !== null) {
			if (match.index > lastIndex) {
				parts.push({ text: text.slice(lastIndex, match.index) });
			}
			parts.push({ text: match[0], href: match[0] });
			lastIndex = linkRe.lastIndex;
		}

		if (lastIndex < text.length) {
			parts.push({ text: text.slice(lastIndex) });
		}

		if (parts.every((p) => !p.href)) {
			return text;
		}

		return parts.map((part, i) =>
			part.href ? (
				<span
					key={i}
					className="cursor-pointer text-[#ffd166] hover:text-[#ffe19b] hover:underline"
					onClick={(e) => {
						e.stopPropagation();
						navigate(part.href!);
					}}
				>
					{part.text}
				</span>
			) : (
				<span key={i}>{part.text}</span>
			),
		);
	}

	const navigate = useCallback(
		(href: string) => {
			onClose();
			router.push(href);
		},
		[onClose, router],
	);

	// ── Minimal terminal markdown renderer ───────────────────────
	// Applies to AI responses only (`line.isAiResponse`). Renders fenced
	// code, headings, list bullets, **bold**, `inline code`, and existing
	// path linkify as React elements — never dangerouslySetInnerHTML, since
	// content is model output. Unmatched tokens fall back to plain text.
	const INLINE_TOKEN_RE = /(`[^`]+`|\*\*[^*]+\*\*|\/(?:context|apps|books|movies|memories)(?:\/[a-z0-9][a-z0-9-]*)?)/gi;
	const FENCE_RE = /^```/;
	const HEADING_RE = /^#{1,3}\s+(.*)$/;
	const LIST_ITEM_RE = /^\s*(?:[-*]|\d+\.)\s+(.*)$/;

	function renderInline(content: string) {
		const parts: React.ReactNode[] = [];
		let lastIndex = 0;
		let match: RegExpExecArray | null;

		// Reset the global-flag regex state — without this, exec() resumes from
		// wherever the previous call left off and early tokens get dropped.
		INLINE_TOKEN_RE.lastIndex = 0;

		while ((match = INLINE_TOKEN_RE.exec(content)) !== null) {
			if (match.index > lastIndex) {
				parts.push(content.slice(lastIndex, match.index));
			}
			const tok = match[0];
			if (tok.startsWith("`") && tok.endsWith("`")) {
				parts.push(
					<code key={parts.length} className="rounded bg-[#1e2b22]/80 px-1 text-[#7ee59a]">
						{tok.slice(1, -1)}
					</code>,
				);
			} else if (tok.startsWith("**") && tok.endsWith("**")) {
				parts.push(
					<strong key={parts.length} className="font-bold text-[#fff4c2]">
						{tok.slice(2, -2)}
					</strong>,
				);
			} else {
				// Any other INLINE_TOKEN_RE match is a site path link by construction.
				parts.push(
					<span
						key={parts.length}
						className="cursor-pointer text-[#ffd166] hover:text-[#ffe19b] hover:underline"
						onClick={(e) => {
							e.stopPropagation();
							navigate(tok);
						}}
					>
						{tok}
					</span>,
				);
			}
			lastIndex = INLINE_TOKEN_RE.lastIndex;
		}

		if (lastIndex < content.length) {
			parts.push(content.slice(lastIndex));
		}

		return parts.length > 0 ? parts : content;
	}

	function renderMarkdown(content: string) {
		const rawLines = content.split("\n");
		const blocks: React.ReactNode[] = [];
		let i = 0;
		let key = 0;

		while (i < rawLines.length) {
			const line = rawLines[i];

			if (FENCE_RE.test(line.trimStart())) {
				const code: string[] = [];
				i++;
				while (i < rawLines.length && !FENCE_RE.test(rawLines[i].trimStart())) {
					code.push(rawLines[i]);
					i++;
				}
				i++;
				blocks.push(
					<pre key={key++} className="my-1 overflow-x-auto whitespace-pre rounded border border-[#2d4a3a] bg-[#12201a]/70 px-2 py-1 text-[#8cf8ff]">
						{code.join("\n") || " "}
					</pre>,
				);
				continue;
			}

			const heading = HEADING_RE.exec(line);
			if (heading) {
				blocks.push(
					<div key={key++} className="mt-1 font-bold text-[#d7b6ff]">
						{renderInline(heading[1])}
					</div>,
				);
				i++;
				continue;
			}

			const listItem = LIST_ITEM_RE.exec(line);
			if (listItem) {
				blocks.push(
					<div key={key++} className="pl-3">
						<span className="mr-1.5 text-[#7ee59a]">•</span>
						{renderInline(listItem[1])}
					</div>,
				);
				i++;
				continue;
			}

			const para: string[] = [];
			while (
				i < rawLines.length &&
				!FENCE_RE.test(rawLines[i].trimStart()) &&
				!HEADING_RE.test(rawLines[i]) &&
				!LIST_ITEM_RE.test(rawLines[i])
			) {
				para.push(rawLines[i]);
				i++;
			}
			if (para.length > 0) {
				blocks.push(<div key={key++}>{renderInline(para.join("\n"))}</div>);
			}
		}

		return blocks.length > 0 ? blocks : content;
	}

	return (
		<div className="crt-window__shell">
			<div className="crt-window__bezel">
				<div className="crt-window__glass">
					<div className="crt-window__screen">
						{/* Terminal Header */}
						<div className="crt-window__head flex items-center justify-between px-4 py-2 sm:px-6">
							<div className="flex items-center gap-2">
								<span className="crt-status-led" data-booting={!showInput || undefined} />
								<span className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#a9ffbf]/75 sm:text-[11px]">
									USCSS Prometheus — MU-TH-UR 6000
								</span>
							</div>								<span
									data-booting={!showInput || undefined}
									className="hidden text-[9px] uppercase tracking-[0.32em] text-[#7ee59a]/45 transition-all duration-500 sm:inline"
								>
									LINE READY
								</span>
						</div>

						{/* Terminal Content */}
						<div
							ref={terminalRef}
							role="log"
							aria-label="Terminal output"
							aria-live={isGenerating ? "off" : "polite"}
							className={'crt-window__output relative overflow-y-auto font-mono text-[11px] sm:text-sm ' + (inline ? 'h-[380px] px-3 pb-3 pt-2 sm:h-[480px] sm:px-4 sm:pb-4 sm:pt-2.5' : 'crt-window__output--modal min-h-[300px] px-4 pb-5 pt-3 sm:min-h-0 sm:px-6 sm:pb-6 sm:pt-4')}
							onClick={() => inputRef.current?.focus()}
						>
							{/* Boot scanline: horizontal CRT sweep during boot */}
							{!showInput && <div className="crt-window__scanline" aria-hidden="true" />}

							{/* Terminal lines */}
							{lines.map((line, index) => (
								<div
									key={index}
									data-art={line.isArt ? true : undefined}
									className={`whitespace-pre-wrap leading-relaxed ${
										line.type === "input"
											? "text-[#8cf8ff]"
											: line.type === "error"
												? "text-[#ff6b6b]"
										: line.type === "boot"
											? bootLineClass										: line.type === "system"
											? line.color && line.isArt
												? artLineClass
												: line.color
													? ""
													: "text-[#d7b6ff]"
														: line.type === "search-result"
															? "cursor-pointer text-[#ffd166] hover:text-[#ffe19b] hover:underline"
															: "text-[#caffbd]"
									} ${line.isAnimated ? "animate-fade-in" : ""}`}
									style={{
										color: line.color || undefined,
										textShadow: line.color
											? line.color.startsWith("var(")
												// Theme-token colors: glow via the theme's own tokens
												? "0 0 9px var(--term-glow-strong), 0 0 22px var(--term-glow-soft)"
												: `0 0 9px ${line.color}88, 0 0 22px ${line.color}33`
											: line.type === "input"
												? "0 0 9px rgba(140,248,255,0.58), 0 0 20px rgba(140,248,255,0.18)"
										: line.type === "boot"
											? bootLineShadow
											: line.type === "system"
														? "0 0 9px rgba(215,182,255,0.52), 0 0 18px rgba(215,182,255,0.14)"
														: line.type === "search-result"
															? "0 0 8px rgba(255,209,102,0.56), 0 0 18px rgba(255,209,102,0.16)"
															: "0 0 7px rgba(202,255,189,0.44), 0 0 18px rgba(91,255,136,0.12)",
									}}
									onClick={() => {
										if (
											line.type === "search-result" &&
											line.href
										) {
											onClose();
											router.push(line.href);
										}
									}}
								>
									{line.isAiResponse
										? renderMarkdown(line.content)
										: renderContentWithLinks(line.content)}
								</div>
							))}

							{/* Input line - only shown after boot */}
							{showInput && (
								<form
									onSubmit={handleSubmit}
									className="animate-fade-in flex items-center gap-2"
								>
									<span
										className={`animate-pulse font-semibold ${isAiMode ? "text-[#d7b6ff]" : "text-[#8cf8ff]"}`}
									>
										{isAiMode ? "ai >" : ">"}
									</span>
									<input
										ref={inputRef}
										type="text"
										value={input}
										onChange={(e) => setInput(e.target.value)}
										onKeyDown={handleKeyDown}
										onFocus={() => onInputFocus?.()}
										disabled={isGenerating || isLoading}
										aria-label={
											isAiMode
												? "Chat with the site AI"
												: "Terminal command input"
										}
										className="flex-1 bg-transparent text-[#dcffd6] outline-none disabled:opacity-50 max-sm:text-[16px]"
										style={{
											textShadow:
												"0 0 7px rgba(220,255,214,0.42), 0 0 18px rgba(91,255,136,0.14)",
											caretColor: isAiMode
												? "rgba(215,182,255,0.95)"
												: "rgba(140,248,255,0.95)",
										}}
										placeholder={
											isGenerating
												? "AI is typing..."
												: isLoading
													? "AI is downloading..."
													: ""
										}
										autoComplete="off"
										autoCorrect="off"
										autoCapitalize="off"
										spellCheck="false"
									/>
								</form>
							)}
						</div>
					</div>
				</div>
			</div>

			<div className="crt-window__deck">
				<div className="crt-brand-plate">Weyland-Yutani</div>
				<div className="crt-vent-slots" aria-hidden="true">
					<span />
					<span />
					<span />
					<span />
					<span />
				</div>
				<button
					type="button"
					ref={powerBtnRef}
					onClick={handlePowerClick}
					className="crt-power-button"
					data-active={buttonReady || undefined}
					data-loading={(!buttonReady && active) || undefined}
					aria-label="Close terminal"
				>
					<span />
				</button>
			</div>
		</div>
	);
}
