"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { AlienRoomBackdrop } from "./AlienRoomBackdrop";
import { DesktopMenuBar } from "./DesktopMenuBar";
import { ScreenOverlay } from "./ScreenOverlay";
import { getStoredTerminalTheme } from "./retro-terminal/theme";

interface RetroDesktopProps {
	children: React.ReactNode;
	onMinimize?: () => void;
	onClose?: () => void;
}

export function RetroDesktop({
	children,
	onMinimize,
	onClose,
}: RetroDesktopProps) {
	const [isMinimized, setIsMinimized] = useState(false);
	const router = useRouter();

	// Follow the CRT terminal's persisted color theme so every
	// surface rendered inside the shell inherits the --term-* tokens.
	const [termTheme, setTermTheme] = useState<string>("phosphor");
	useEffect(() => {
		setTermTheme(getStoredTerminalTheme());
	}, []);

	const handleMinimize = () => {
		setIsMinimized(!isMinimized);
		onMinimize?.();
	};

	return (
		<div
			data-term-theme={termTheme}
			className="retro-desktop-shell group fixed inset-0 z-40 overflow-hidden"
		>
			{/* Outer shell with plastic texture */}
			<div className="absolute inset-0 rounded-lg transition-all duration-500 bg-gradient-to-b from-[#2a2a35] via-[#1e1e26] to-[#121218]">
				{/* Plastic grain texture overlay */}
				<div className="plastic-grain pointer-events-none absolute inset-0" />

				{/* Shell highlight - top reflection */}
				<div className="absolute inset-x-6 top-2 h-6 rounded-full bg-white/30 opacity-50 blur-md" />

				{/* Bottom lip shadow */}
				<div className="absolute inset-x-0 bottom-0 h-10 rounded-b-lg bg-gradient-to-t from-black/15 to-transparent" />

				{/* Left edge highlight */}
				<div className="absolute inset-y-6 left-0 w-px rounded-full bg-white/25" />

				{/* Right edge shadow */}
				<div className="absolute inset-y-6 right-0 w-px rounded-full bg-black/15" />
			</div>

			{/* Inner bezel frame */}
			<div className="absolute inset-1 rounded-md transition-all duration-300 bg-gradient-to-b from-[#1a1a22] to-[#0f0f14] shadow-[inset_0_2px_4px_rgba(0,0,0,0.5),inset_0_-2px_4px_rgba(255,255,255,0.05)]">
				{/* Bezel highlight */}
				<div className="absolute inset-x-2 top-1 h-px rounded-full bg-white/40" />
			</div>

			{/* Main CRT screen area */}
		<div className="absolute inset-2 overflow-hidden rounded transition-all duration-300 shadow-[inset_0_0_80px_rgba(0,0,0,0.95),inset_0_0_20px_rgba(255,255,255,0.03)]"
			style={{ background: "var(--term-screen-bg, #050508)" }}>
				{/* Alien-room atmosphere behind the CRT terminal (homepage only) */}
				<AlienRoomBackdrop />

				{/* CRT screen overlay effects */}
				<ScreenOverlay />

					{/* Global Desktop Menu Bar */}
				<DesktopMenuBar />

				{/* Content container */}
				<div id="retro-scroll" className="relative z-0 h-[calc(100%-2rem)] w-full overflow-auto">

					{/* Main content */}
					<div
						className={`transition-all duration-300 ${isMinimized ? "hidden" : ""}`}
					>
						{children}
					</div>

					{/* Minimized state indicator */}
					{isMinimized && (
						<div className="flex h-40 items-center justify-center text-sm text-white/40">
							Window Minimized
						</div>
					)}
				</div>
			</div>

		</div>
	);
}
