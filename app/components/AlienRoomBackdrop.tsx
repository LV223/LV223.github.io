"use client";

import { usePathname } from "next/navigation";

// Procedural SVG-turbulence grain (same source as NoiseOverlay.tsx, scoped
// locally to the room so the haze picks up a slight film-grain texture
// without double-graining the whole viewport).
const NOISE_DATA_URI =
	"data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E";

/**
 * Alien (1979) "Mother-chamber" atmosphere behind the homepage CRT terminal.
 *
 * Cold teal-dominant haze with amber accents, slow volumetric fog drift,
 * sparse rack-light beams piercing the haze, a faint structural grid, two
 * distant indicator lights, and a film-grain layer — all pointer-events-none
 * and stacked below the terminal (which renders above via the normal children
 * flow). Frozen under prefers-reduced-motion. Homepage-only: returns null on
 * other routes so the standard screen backdrop is untouched elsewhere.
 */
export function AlienRoomBackdrop() {
	const pathname = usePathname();
	if (pathname !== "/") return null;

	return (
		<div
			className="pointer-events-none absolute inset-0 overflow-hidden"
			aria-hidden="true"
		>
			{/* Base haze — cold teal top-left, amber bottom-right, deep vignette */}
			<div
				className="absolute inset-0"
				style={{
					background: [
						"radial-gradient(ellipse 80% 60% at 30% 18%, rgba(18,52,58,0.55), transparent 60%)",
						"radial-gradient(ellipse 70% 50% at 72% 82%, rgba(78,52,18,0.32), transparent 55%)",
						"radial-gradient(circle at 50% 50%, transparent 35%, rgba(0,0,0,0.92) 92%)",
						"#02040a",
					].join(", "),
				}}
			/>

			{/* Volumetric fog — cold teal blob, slow drift */}
			<div
				className="alien-fog absolute -left-[10%] top-[8%] h-[70%] w-[60%] rounded-full opacity-[0.08]"
				style={{
					background:
						"radial-gradient(circle, rgba(28,96,92,0.9), transparent 65%)",
					filter: "blur(40px)",
				}}
			/>
			{/* Volumetric fog — warm amber blob, slow drift (reverse phase) */}
			<div
				className="alien-fog alien-fog--amber absolute -right-[10%] bottom-[2%] h-[60%] w-[55%] rounded-full opacity-[0.07]"
				style={{
					background:
						"radial-gradient(circle, rgba(110,72,28,0.9), transparent 65%)",
					filter: "blur(46px)",
				}}
			/>

			{/* Rack light beams — thin vertical gradients piercing the haze */}
			<div
				className="absolute top-0 bottom-0 left-[18%] w-px opacity-30"
				style={{
					background:
						"linear-gradient(to bottom, transparent, rgba(130,190,180,0.55) 35%, rgba(130,190,180,0.25) 65%, transparent)",
					filter: "blur(6px)",
				}}
			/>
			<div
				className="alien-beam-pulse absolute top-0 bottom-0 left-[47%] w-px"
				style={{
					background:
						"linear-gradient(to bottom, transparent, rgba(150,205,195,0.6) 40%, transparent 80%)",
					filter: "blur(6px)",
				}}
			/>
			<div
				className="absolute top-0 bottom-0 left-[78%] w-px opacity-25"
				style={{
					background:
						"linear-gradient(to bottom, transparent, rgba(130,190,180,0.45) 50%, transparent)",
					filter: "blur(6px)",
				}}
			/>

			{/* Depth grid — faint horizontal structural lines */}
			<div
				className="absolute inset-0 opacity-[0.04]"
				style={{
					background:
						"repeating-linear-gradient(to bottom, transparent 0 38px, rgba(120,180,170,0.4) 38px 39px)",
				}}
			/>

			{/* Distant indicator lights — instrument panels receding into haze */}
			<span
				className="alien-indicator-pulse absolute bottom-8 left-8 block h-[3px] w-[3px] rounded-full"
				style={{
					backgroundColor: "rgba(255,170,40,0.9)",
					boxShadow: "0 0 6px rgba(255,170,40,0.7)",
				}}
			/>
			<span
				className="absolute bottom-8 right-8 block h-[3px] w-[3px] rounded-full opacity-80"
				style={{
					backgroundColor: "rgba(80,220,120,0.85)",
					boxShadow: "0 0 6px rgba(80,220,120,0.6)",
				}}
			/>

			{/* Atmospheric grain — slight film-grain texture on the haze */}
			<div
				className="absolute inset-0 opacity-[0.04]"
				style={{
					backgroundImage: `url("${NOISE_DATA_URI}")`,
					backgroundRepeat: "repeat",
					backgroundSize: "256px 256px",
					mixBlendMode: "overlay",
				}}
			/>
		</div>
	);
}
