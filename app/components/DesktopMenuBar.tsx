"use client";

import { useState, useEffect } from "react";
import {
	IconWifi,
	IconCommand,
	IconTerminal2,
	IconVolume,
	IconAlienFilled,
} from "@tabler/icons-react";
import { getStoredTerminalTheme } from "@/components/retro-terminal/theme";

export function DesktopMenuBar() {
	const [time, setTime] = useState("");
	const [activeDropdown, setActiveDropdown] = useState<string | null>(null);

	// Follow the CRT terminal's persisted color theme
	const [termTheme, setTermTheme] = useState<string>("phosphor");
	useEffect(() => {
		setTermTheme(getStoredTerminalTheme());
	}, []);

	// Update time every second
	useEffect(() => {
		const updateClock = () => {
			const now = new Date();
			const timeString = now.toLocaleTimeString([], {
				hour: "2-digit",
				minute: "2-digit",
				hour12: true,
			});
			setTime(timeString);
		};
		updateClock();
		const interval = setInterval(updateClock, 1000);
		return () => clearInterval(interval);
	}, []);

	// Global click listener to close dropdowns
	useEffect(() => {
		const handleGlobalClick = () => {
			setActiveDropdown(null);
		};
		window.addEventListener("click", handleGlobalClick);
		return () => window.removeEventListener("click", handleGlobalClick);
	}, []);

	const toggleDropdown = (menu: string, e: React.MouseEvent) => {
		e.stopPropagation();
		setActiveDropdown(activeDropdown === menu ? null : menu);
	};

	const openTerminal = (e: React.MouseEvent) => {
		e.stopPropagation();
		window.dispatchEvent(new CustomEvent("open-retro-terminal"));
		setActiveDropdown(null);
	};

	const triggerCommandPalette = (e: React.MouseEvent) => {
		e.stopPropagation();
		// Dispatch keyboard event for Cmd+K to trigger TerminalCommandPalette
		const event = new KeyboardEvent("keydown", {
			key: "k",
			metaKey: true,
			bubbles: true,
		});
		document.dispatchEvent(event);
		setActiveDropdown(null);
	};

	// Battery simulation — full segments / empty segments
	const batteryPct = 92;
	const batterySegs = 10;
	const fullSegs = Math.round((batteryPct / 100) * batterySegs);

	return (
		<div
			data-term-theme={termTheme}
			className="retro-top-bar sticky top-0 z-50 flex h-9 w-full select-none items-center justify-between px-3 font-mono text-xs sm:px-4"
		>
			{/* Left Side: System & Navigation Menus */}
			<div className="flex items-center gap-1.5">
				{/* Retro System Menu */}
				<div className="relative">
					<button
						onClick={(e) => toggleDropdown("system", e)}
						data-open={activeDropdown === "system" || undefined}
						className="retro-top-bar__menu h-7 px-2"
						aria-haspopup="menu"
						aria-expanded={activeDropdown === "system"}
					>
						<IconAlienFilled size={15} className="leading-none" />
					</button>

					{activeDropdown === "system" && (
						<div className="retro-top-bar__panel absolute left-0 z-50 mt-1.5 w-56 py-1">
							<button
								onClick={triggerCommandPalette}
								className="retro-top-bar__panel-item"
							>
								<IconCommand size={14} className="shrink-0" />
								<span className="flex-1">Command Palette</span>
								<span className="text-[9px] opacity-60">
									⌘K
								</span>
							</button>
							<div className="retro-top-bar__panel-divider" />
							<button
								onClick={() => (window.location.href = "/")}
								className="retro-top-bar__panel-item"
							>
								Log Out...
							</button>
						</div>
					)}
				</div>

				{/* File Dropdown */}
				<div className="relative">
					<button
						onClick={(e) => toggleDropdown("file", e)}
						data-open={activeDropdown === "file" || undefined}
						className="retro-top-bar__menu h-7 px-2.5 font-bold"
						aria-haspopup="menu"
						aria-expanded={activeDropdown === "file"}
					>
						File
					</button>
					{activeDropdown === "file" && (
						<div className="retro-top-bar__panel absolute left-0 z-50 mt-1.5 w-48 py-1">
							<button
								onClick={openTerminal}
								className="retro-top-bar__panel-item"
							>
								<IconTerminal2 size={14} className="shrink-0" />
								<span>Open Terminal</span>
							</button>
							<button
								onClick={() => (window.location.href = "/context")}
								className="retro-top-bar__panel-item"
							>
								Open Context
							</button>
						</div>
					)}
				</div>

				{/* Special Dropdown */}
				<div className="relative">
					<button
						onClick={(e) => toggleDropdown("special", e)}
						data-open={activeDropdown === "special" || undefined}
						className="retro-top-bar__menu h-7 px-2.5"
						aria-haspopup="menu"
						aria-expanded={activeDropdown === "special"}
					>
						System
					</button>
					{activeDropdown === "special" && (
						<div className="retro-top-bar__panel absolute left-0 z-50 mt-1.5 w-52 py-1">
							<button
								onClick={() => {
									localStorage.clear();
									window.location.reload();
								}}
								className="retro-top-bar__panel-item"
								style={{ color: "var(--term-error)" }}
							>
								Reset Cache & Reboot
							</button>
						</div>
					)}
				</div>
			</div>

			{/* Right Side: Simulated system details + clock */}
			<div className="flex items-center gap-3">
				{/* Simulated WiFi */}
				<IconWifi
					size={15}
					className="retro-top-bar__status cursor-pointer"
					title="Simulated AirPort: Connected"
				/>

				{/* Simulated Audio */}
				<IconVolume
					size={15}
					className="retro-top-bar__status cursor-pointer"
					title="Speaker: 80%"
				/>

				{/* Simulated Battery — segmented CRT bar */}
				<div
					className="retro-top-bar__battery cursor-pointer"
					title={`Battery: ${batteryPct}% (Simulated)`}
				>
					<span className="scale-90 text-[10px]">
						{batteryPct}%
					</span>
					<span className="retro-top-bar__battery-cell">
						{Array.from({ length: batterySegs }).map((_, i) => (
							<span
								key={i}
								className="retro-top-bar__battery-seg"
								style={{
									opacity: i < fullSegs ? 1 : 0.15,
									boxShadow:
										i < fullSegs
											? undefined
											: "none",
								}}
							/>
						))}
					</span>
				</div>

				{/* Divider */}
				<span className="retro-top-bar__status select-none opacity-30">
					|
				</span>

				{/* Time clock with status LED */}
				<span className="retro-top-bar__status flex items-center gap-1.5 font-bold tracking-tight">
					<span className="crt-status-led" aria-hidden="true" />
					{time || "12:00 PM"}
				</span>
			</div>
		</div>
	);
}