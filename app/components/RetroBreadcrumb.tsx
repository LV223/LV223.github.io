"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { IconArrowLeft, IconDeviceDesktop } from "@tabler/icons-react";
import { getStoredTerminalTheme } from "@/components/retro-terminal/theme";

interface RetroBreadcrumbProps {
	title: string;
}

export function RetroBreadcrumb({ title }: RetroBreadcrumbProps) {
	const [isVisible, setIsVisible] = useState(false);
	const ref = useRef<HTMLDivElement>(null);

	// Follow the CRT terminal's persisted color theme
	const [termTheme, setTermTheme] = useState<string>("phosphor");
	useEffect(() => {
		setTermTheme(getStoredTerminalTheme());
	}, []);

	// Animate in on mount with a staggered entrance
	useEffect(() => {
		const timer = setTimeout(() => setIsVisible(true), 80);
		return () => clearTimeout(timer);
	}, []);

	return (
		<nav
			ref={ref}
			aria-label="Breadcrumb"
			className={`mb-6 w-full transition-all duration-500 ease-out ${
				isVisible
					? "translate-y-0 opacity-100"
					: "translate-y-3 opacity-0"
			}`}
		>
			{/* === 1980s CLASSIC WINDOW TITLE BAR — CRT terminal chrome === */}
			<div className="retro-context-bar" data-term-theme={termTheme}>
				<div className="retro-context-bar__head flex items-stretch">
					{/* Left: status LED + square window controls */}
					<div className="flex shrink-0 items-center gap-2 px-2.5">
						<span
							className="crt-status-led shrink-0"
							aria-hidden="true"
						/>

						{/* Close → Navigate to Homepage */}
						<Link
							href="/"
							aria-label="Close window and go to homepage"
							className="retro-context-bar__ctl group/close h-4 w-4"
						>
							<span className="absolute inset-[3px] bg-current opacity-80 transition-opacity group-hover/close:opacity-100" />
						</Link>

						{/* Minimize (decorative) */}
						<div
							aria-hidden="true"
							className="retro-context-bar__ctl h-4 w-4"
						>
							<span className="absolute inset-x-[3px] bottom-[3px] top-1/2 bg-current opacity-80" />
						</div>

						{/* Zoom (decorative) */}
						<div
							aria-hidden="true"
							className="retro-context-bar__ctl h-4 w-4"
						>
							<span className="absolute inset-x-[3px] top-[3px] bottom-1/2 bg-current opacity-80" />
						</div>
					</div>

					{/* Divider */}
					<div className="w-px shrink-0 bg-current opacity-10" />

					{/* Centered title */}
					<span className="retro-context-bar__title flex-1 truncate px-3 py-1.5 text-center font-mono text-xs font-bold uppercase tracking-[0.2em] sm:text-sm">
						{title}
					</span>

					{/* Right: Home link — chunky beveled CRT button */}
					<Link
						href="/"
						className="retro-context-bar__home group gap-1.5 px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider sm:gap-2 sm:px-3 sm:text-xs"
					>
						<IconArrowLeft
							size={13}
							className="transition-transform duration-100 group-hover:-translate-x-0.5"
						/>
						<IconDeviceDesktop
							size={13}
							className="transition-transform duration-100 group-hover:scale-110"
						/>
						<span className="hidden sm:inline">Home</span>
					</Link>
				</div>
			</div>
		</nav>
	);
}