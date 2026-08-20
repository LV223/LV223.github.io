"use client";
import Image from "next/image";
import { useEffect, useRef, useState, useCallback } from "react";
import { RetroTerminal } from "./RetroTerminal";

interface HeroSectionProps {
	macPosition: "center" | "top";
}

const HeroSection = ({ macPosition }: HeroSectionProps) => {
	const containerRef = useRef<HTMLDivElement>(null);
	const [scrollY, setScrollY] = useState(0);
	const [terminalKey, setTerminalKey] = useState(0);
	const [isMobile, setIsMobile] = useState(false);

	// Coarse-pointer devices (phones, tablets) get the static Mac visual
	// instead of the inline CRT terminal; the terminal is disabled entirely
	// on touch devices.
	useEffect(() => {
		const mq = window.matchMedia("(pointer: coarse)");
		const update = () => setIsMobile(mq.matches);
		update();
		mq.addEventListener("change", update);
		return () => mq.removeEventListener("change", update);
	}, []);

	useEffect(() => {
		const handleScroll = () => {
			setScrollY(window.scrollY);
		};

		window.addEventListener("scroll", handleScroll, { passive: true });
		return () => window.removeEventListener("scroll", handleScroll);
	}, []);

	const parallaxOffset = scrollY * 0.3;

	const handleTerminalClose = useCallback(() => {
		// Reboot the terminal: increment key to force remount
		setTerminalKey((k) => k + 1);
	}, []);

	return (
		<div
			ref={containerRef}
			className="relative flex min-h-[calc(var(--app-vh,100svh)-3rem)] w-full flex-col items-center justify-center px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6"
		>
			<div className="relative z-10 mb-3 sm:mb-5">
				<div
					className="relative mx-auto max-w-[820px] transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
					style={{
						transform: `translateY(${parallaxOffset * 0.2}px)`,
					}}
				>
					<div key={`terminal-${terminalKey}`} className="animate-fade-in">
						{isMobile ? (
							// Mobile: the CRT terminal is replaced by a static
							// Mac visual — the terminal is disabled on touch
							// devices.
							<Image
								src="/images/projects/mac.png"
								alt="Mac"
								width={858}
								height={1030}
								priority
								className="mx-auto w-full max-w-[400px]"
							/>
						) : (
							<RetroTerminal
								isOpen={true}
								onClose={handleTerminalClose}
								variant="inline"
								active
							/>
						)}
					</div>
				</div>
			</div>

			{macPosition === "top" && (
				<div className="mx-auto max-w-[400px] space-y-2 text-center text-lg md:text-xl lg:text-xl"></div>
			)}
		</div>
	);
};

export default HeroSection;
