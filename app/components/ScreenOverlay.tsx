"use client";

interface ScreenOverlayProps {
	className?: string;
}

/**
 * Lightweight CRT screen overlay effect.
 *
 * Renders scanlines, screen curvature shadow, purple/cyan glow,
 * glass reflection streak, external bloom, and CRT flicker animation.
 *
 * All effects use pointer-events-none and are positioned absolutely
 * within whatever container they're placed in. Add `fixed inset-0`
 * via className for viewport coverage, or `absolute inset-0` for
 * container coverage.
 */
export function ScreenOverlay({ className = "" }: ScreenOverlayProps) {
	return (
		<div
			className={`pointer-events-none absolute inset-0 ${className}`}
			aria-hidden="true"
		>
			{/* Screen scanlines - subtle CRT luminance lines */}
			<div className="screen-scanlines absolute inset-0 z-20" />

			{/* Screen curvature - soft edge shadow for depth */}
			<div className="screen-curvature absolute inset-0 z-20" />

			{/* Screen glow - theme-aware purple/cyan gradient (reduced on mobile) */}
			<div className="absolute inset-0 z-10 bg-gradient-to-br from-purple-500/3 via-transparent to-cyan-500/3 dark:from-purple-900/12 dark:via-transparent dark:to-cyan-900/12 max-sm:from-purple-500/1 max-sm:via-transparent max-sm:to-cyan-500/1 max-sm:dark:from-purple-900/5 max-sm:dark:via-transparent max-sm:dark:to-cyan-900/5" />

			{/* Glass reflection streak - top highlight (hidden on mobile) */}
			<div className="glass-reflection absolute inset-x-[12%] top-[3%] z-20 h-[12%] rounded-full opacity-30 blur-sm max-md:inset-x-[8%] max-md:top-[2%] max-md:h-[10%] max-sm:hidden" />

			{/* External glow bloom - sits behind the screen area (hidden on mobile) */}
			<div className="absolute -inset-3 -z-10 bg-gradient-to-r from-purple-500/10 via-transparent to-cyan-500/10 opacity-40 blur-xl dark:from-purple-500/15 dark:to-cyan-500/15 max-sm:hidden" />

			{/* CRT flicker - very subtle luminance flutter (hidden on mobile; hidden for reduced motion) */}
			<div className="crt-flicker absolute inset-0 z-30 max-sm:hidden motion-reduce:hidden" />
		</div>
	);
}
