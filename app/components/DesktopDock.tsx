"use client";

import { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
	IconDeviceDesktop,
	IconNotebook,
	IconTerminal2,
	IconCommand,
} from "@tabler/icons-react";

interface DockItem {
	id: string;
	label: string;
	icon: React.ComponentType<any>;
	action: (router: any) => void;
	pathPattern?: string; // Pattern to check if active
}

export function DesktopDock() {
	const router = useRouter();
	const pathname = usePathname();
	const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
	const [activeApps, setActiveApps] = useState<Record<string, boolean>>({});

	// Track running apps like Terminal
	useEffect(() => {
		const checkActive = () => {
		const activeState: Record<string, boolean> = {
			home: pathname === "/",
			context: pathname.startsWith("/context"),
		};
			setActiveApps(activeState);
		};
		checkActive();
	}, [pathname]);

	// Receive event if terminal or command palette opens to mark them active
	useEffect(() => {
		const handleTerminalOpen = () => {
			setActiveApps((prev) => ({ ...prev, terminal: true }));
		};
		window.addEventListener("open-retro-terminal", handleTerminalOpen);
		return () =>
			window.removeEventListener(
				"open-retro-terminal",
				handleTerminalOpen,
			);
	}, []);

	const items: DockItem[] = [
		{
			id: "home",
			label: "Finder",
			icon: IconDeviceDesktop,
			action: (r) => r.push("/"),
			pathPattern: "/",
		},
		{
			id: "context",
			label: "Context",
			icon: IconNotebook,
			action: (r) => r.push("/context"),
			pathPattern: "/context",
		},
		{
			id: "terminal",
			label: "Terminal",
			icon: IconTerminal2,
			action: () => {
				window.dispatchEvent(new CustomEvent("open-retro-terminal"));
				setActiveApps((prev) => ({ ...prev, terminal: true }));
			},
		},
		{
			id: "commands",
			label: "Commands",
			icon: IconCommand,
			action: () => {
				const event = new KeyboardEvent("keydown", {
					key: "k",
					metaKey: true,
					bubbles: true,
				});
				document.dispatchEvent(event);
			},
		},
	];

	const getScaleClass = (index: number) => {
		if (hoveredIndex === null) return "scale-100";
		const distance = Math.abs(index - hoveredIndex);
		if (distance === 0) return "scale-[1.35] -translate-y-2";
		if (distance === 1) return "scale-115 -translate-y-0.5";
		return "scale-100";
	};

	return (
		<div className="absolute bottom-4 left-1/2 z-40 -translate-x-1/2 select-none">
			<div
				className="flex items-end gap-3 rounded-2xl border border-white/[0.06] bg-gradient-to-b from-[#1e1e2e] to-[#141422] px-4 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-3px_6px_rgba(0,0,0,0.5),0_8px_24px_rgba(0,0,0,0.6)] transition-all duration-300"
				onMouseLeave={() => setHoveredIndex(null)}
			>
				{items.map((item, index) => {
					const Icon = item.icon;
					const isActive =
						activeApps[item.id] ||
						(item.pathPattern && pathname === item.pathPattern);

					return (
						<div
							key={item.id}
							className="group relative flex cursor-pointer flex-col items-center"
							onMouseEnter={() => setHoveredIndex(index)}
							onClick={() => item.action(router)}
						>
							{/* Label Tooltip */}
							<div
								className="pointer-events-none absolute -top-10 whitespace-nowrap rounded border border-white/10 bg-[#1e1e2d] px-2 py-1 font-mono text-[10px] text-white opacity-0 shadow-md transition-opacity duration-200 group-hover:opacity-100"
							>
								{item.label}
							</div>

							{/* Icon circular wrapper with beveled emboss */}
							<div
								className={`rounded-xl border border-white/[0.06] bg-gradient-to-b from-[#2a2a3a] to-[#1a1a28] p-2.5 text-cyan-400 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),inset_0_-2px_4px_rgba(0,0,0,0.4)] transition-all duration-200 ease-out hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.1),inset_0_-2px_4px_rgba(0,0,0,0.4),0_0_15px_rgba(34,211,238,0.35)] group-hover:text-purple-400 ${getScaleClass(index)}`}
							>
								<Icon size={22} />
							</div>

							{/* Active indicator — OS 9-style triangle */}
							<div className="mt-1 flex h-1.5 w-2 items-center justify-center">
								{isActive && (
									<div
										className="h-0 w-0 border-l-[3px] border-r-[3px] border-b-[5px] border-l-transparent border-r-transparent border-b-cyan-400 drop-shadow-[0_0_4px_rgba(34,211,238,0.5)] transition-all duration-200"
									/>
								)}
							</div>
						</div>
					);
				})}
			</div>
		</div>
	);
}
