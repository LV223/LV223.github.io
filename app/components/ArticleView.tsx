"use client";

import { flushSync } from "react-dom";
import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { IconBook2, IconDeviceDesktop } from "@tabler/icons-react";
import { getStoredTerminalTheme } from "@/components/retro-terminal/theme";

type ArticleViewMode = "reading" | "retro";

/** Persisted view preference — reading (flat) is the default. */
const VIEW_KEY = "lv223:article-view";

/**
 * Fired after the article DOM swaps so TableOfContents can re-attach its
 * IntersectionObserver to the freshly mounted headings.
 */
const VIEW_CHANGED_EVENT = "lv223:article-view-changed";

const PROSE =
	"prose prose-lg prose-zinc mx-auto w-full dark:prose-invert prose-h1:tracking-tight prose-a:text-blue-600 prose-a:no-underline hover:prose-a:underline dark:prose-a:text-blue-400";

const RETRO_PROSE = `${PROSE} p-2 sm:p-8 retro-prose`;

const MODES = [
	{ id: "reading" as const, label: "Reading", icon: IconBook2 },
	{ id: "retro" as const, label: "Retro", icon: IconDeviceDesktop },
];

export function ArticleView({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) {
	const [mode, setMode] = useState<ArticleViewMode>("retro");
	const [progress, setProgress] = useState(0);
	const pathname = usePathname();

	// Follow the CRT terminal's persisted color theme so the retro
	// panel inherits the --term-* tokens like every other surface.
	const [termTheme, setTermTheme] = useState<string>("phosphor");
	useEffect(() => {
		setTermTheme(getStoredTerminalTheme());
	}, []);

	// Restore the reader's saved view choice after hydration.
	useEffect(() => {
		const saved = window.localStorage.getItem(VIEW_KEY);
		if (saved === "reading" || saved === "retro") {
			setMode(saved);
		}
	}, []);

	useEffect(() => {
		window.localStorage.setItem(VIEW_KEY, mode);
	}, [mode]);

	// Reading progress through the real scroll container (#retro-scroll).
	// Re-attached on view swap (heights change) and on navigation
	// (PageTransition reuses this instance across routes).
	useEffect(() => {
		const scroller = document.getElementById("retro-scroll");
		if (!scroller) return;

		let raf = 0;
		const update = () => {
			raf = 0;
			const max = scroller.scrollHeight - scroller.clientHeight;
			setProgress(max > 0 ? scroller.scrollTop / max : 0);
		};
		const onScroll = () => {
			if (!raf) raf = requestAnimationFrame(update);
		};

		update();
		scroller.addEventListener("scroll", onScroll, { passive: true });
		window.addEventListener("resize", onScroll);
		return () => {
			if (raf) cancelAnimationFrame(raf);
			scroller.removeEventListener("scroll", onScroll);
			window.removeEventListener("resize", onScroll);
		};
	}, [mode, pathname]);

	const switchMode = (next: ArticleViewMode) => {
		if (next === mode) return;
		// Commit synchronously so the TOC refresh below reads the new DOM.
		flushSync(() => setMode(next));
		window.dispatchEvent(new Event(VIEW_CHANGED_EVENT));
	};

	const article = (
		<article className={mode === "retro" ? RETRO_PROSE : PROSE}>
			<h1 className="text-balance text-3xl font-bold text-black dark:text-zinc-100 md:text-4xl">
				{title}
			</h1>
			{children}
		</article>
	);

	return (
		<div className="flex w-full flex-col items-center">
			{/* View switcher — CRT control strip */}
			<div
				role="group"
				aria-label="Article view"
				data-term-theme={termTheme}
				className="retro-view-switch mb-5"
			>
				<span className="retro-view-switch__led" aria-hidden="true" />
				<span className="retro-view-switch__label" aria-hidden="true">
					View
				</span>
				{MODES.map(({ id, label, icon: Icon }) => (
					<button
						key={id}
						type="button"
						aria-pressed={mode === id}
						onClick={() => switchMode(id)}
						title={
							mode === id
								? `Currently in ${label} view`
								: `Switch to ${label} view`
						}
						className="retro-view-switch__key px-3.5 py-1.5 text-xs font-semibold"
					>
						<Icon className="h-4 w-4" aria-hidden />
						{label}
					</button>
				))}
			</div>

			{/* Keyed so the swap gets a quick entrance animation */}
			<div key={mode} className="animate-view-enter w-full max-w-3xl">
				{mode === "retro" ? (
					/* CRT screen panel — shares the terminal's design
					   system: glass gradient, scanlines, glow, LED. */
					<div
						data-term-theme={termTheme}
						className="retro-screen-panel w-full max-w-none"
					>
						{/* Head strip */}
						<div className="retro-screen-panel__head px-3 py-2 sm:px-4">
							<span
								className="retro-post-card__led"
								aria-hidden="true"
							/>
							<span className="retro-screen-panel__title truncate">
								~/context/{title}
							</span>
							{/* CRT reading progress — thin phosphor bar */}
							<span
								role="progressbar"
								aria-label="Reading progress"
								aria-valuemin={0}
								aria-valuemax={100}
								aria-valuenow={Math.round(progress * 100)}
								className="h-1 w-20 overflow-hidden border border-[var(--term-head-border)] bg-black/50 sm:w-28"
							>
								<span
									className="block h-full bg-[var(--term-accent)] shadow-[0_0_6px_var(--term-glow-strong)] transition-[width] duration-150 ease-out"
									style={{
										width: `${Math.round(progress * 100)}%`,
									}}
								/>
							</span>
						</div>

						{/* Article body — the panel's "screen" */}
						<div className="relative z-[3]">
							{article}

							{/* Brand strip — phosphor hairline */}
							<div className="flex items-center justify-center gap-3 pb-8">
								<div className="h-px flex-1 bg-gradient-to-r from-transparent via-[var(--term-head-border)] to-transparent" />
								<span className="max-w-[60%] truncate text-[10px] font-semibold uppercase tracking-[0.28em] text-[var(--term-fg)] opacity-50">
									{title}
								</span>
								<div className="h-px flex-1 bg-gradient-to-r from-transparent via-[var(--term-head-border)] to-transparent" />
							</div>
						</div>
					</div>
				) : (
					/* Flat reading card — no screws, bezel, scanlines or
					   curvature overlays sitting over the text. */
					<div className="relative rounded-2xl border border-black/[0.07] bg-[#ece8e0]/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_4px_24px_rgba(15,23,42,0.06)] backdrop-blur-xl dark:border-white/[0.08] dark:bg-[#1c1c28]/65 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_8px_32px_rgba(0,0,0,0.35)]">
						{/* Reading progress — sticks to the top of the scroll
						   container while the article is on screen */}
						<div
							role="progressbar"
							aria-label="Reading progress"
							aria-valuemin={0}
							aria-valuemax={100}
							aria-valuenow={Math.round(progress * 100)}
							className={`sticky top-0 z-30 h-1 rounded-full bg-black/[0.04] transition-opacity duration-300 ease-out dark:bg-white/[0.05] ${
								progress > 0 ? "opacity-100" : "opacity-0"
							}`}
						>
							<div
								className="h-full rounded-full bg-blue-600 transition-[width] duration-150 ease-out dark:bg-[var(--link-color)]"
								style={{
									width: `${Math.round(progress * 100)}%`,
								}}
							/>
						</div>
						<div className="px-4 py-8 sm:px-8 sm:py-10 lg:px-12 lg:py-12">
							{article}

							{/* Minimal brand strip — the retro panel's footer,
							   flattened to a hairline rule */}
							<div className="mt-12 flex items-center justify-center gap-3">
								<div className="h-px flex-1 bg-gradient-to-r from-transparent via-zinc-400/60 to-transparent dark:via-zinc-600/60" />
								<span className="max-w-[60%] truncate text-[10px] font-semibold uppercase tracking-[0.28em] text-zinc-500/90 dark:text-zinc-500">
									{title}
								</span>
								<div className="h-px flex-1 bg-gradient-to-r from-transparent via-zinc-400/60 to-transparent dark:via-zinc-600/60" />
							</div>
						</div>
					</div>
				)}
			</div>
		</div>
	);
}
