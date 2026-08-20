"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";

interface CommandItem {
	id: string;
	label: string;
	description: string;
	icon: string;
	shortcut?: string;
	action: () => void;
}

interface TerminalCommandPaletteProps {
	isOpen: boolean;
	onClose: () => void;
	onHelp?: () => void;
}

export function TerminalCommandPalette({
	isOpen,
	onClose,
	onHelp,
}: TerminalCommandPaletteProps) {
	const [selectedIndex, setSelectedIndex] = useState(0);
	const [searchQuery, setSearchQuery] = useState("");
	const router = useRouter();
	const inputRef = useRef<HTMLInputElement>(null);
	const listRef = useRef<HTMLDivElement>(null);

	// Define commands
	const commands: CommandItem[] = [
		{
			id: "terminal",
			label: "terminal",
			description: "Open terminal for full CLI experience",
			icon: "⌘",
			action: () => {
				if (onHelp) {
					onHelp();
				}
			},
		},
		{
			id: "context",
			label: "context",
			description: "Navigate to context",
			icon: "✎",
			action: () => {
				onClose();
				router.push("/context");
			},
		},
	];

	// Filter commands based on search
	const filteredCommands = commands.filter(
		(cmd) =>
			cmd.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
			cmd.description.toLowerCase().includes(searchQuery.toLowerCase()),
	);

	// Reset selection when search changes
	useEffect(() => {
		setSelectedIndex(0);
	}, [searchQuery]);

	// Focus input when opened
	useEffect(() => {
		if (isOpen && inputRef.current) {
			inputRef.current.focus();
		}
	}, [isOpen]);

	// Handle keyboard navigation
	const handleKeyDown = useCallback(
		(e: KeyboardEvent) => {
			if (!isOpen) return;

			if (e.key === "Escape") {
				onClose();
			} else if (e.key === "ArrowDown") {
				e.preventDefault();
				setSelectedIndex((prev) =>
					prev < filteredCommands.length - 1 ? prev + 1 : prev,
				);
			} else if (e.key === "ArrowUp") {
				e.preventDefault();
				setSelectedIndex((prev) => (prev > 0 ? prev - 1 : prev));
			} else if (e.key === "Enter" && filteredCommands[selectedIndex]) {
				e.preventDefault();
				filteredCommands[selectedIndex].action();
			}
		},
		[isOpen, onClose, filteredCommands, selectedIndex],
	);

	useEffect(() => {
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [handleKeyDown]);

	// Scroll selected item into view
	useEffect(() => {
		if (listRef.current) {
			const selectedElement = listRef.current.children[
				selectedIndex
			] as HTMLElement;
			if (selectedElement) {
				selectedElement.scrollIntoView({
					block: "nearest",
					behavior: "smooth",
				});
			}
		}
	}, [selectedIndex]);

	if (!isOpen) return null;

	return (
		<div className="fixed inset-0 z-50 flex items-start justify-center overflow-hidden p-3 pt-[13vh] sm:p-4 sm:pt-[16vh]">
			{/* Backdrop */}
			<div
				className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(17,35,24,0.62),rgba(0,0,0,0.74)_58%,rgba(0,0,0,0.92))] backdrop-blur-md transition-opacity"
				onClick={onClose}
				aria-hidden="true"
			/>

			{/* Command Palette Container */}
			<div
				className="crt-window crt-window--command animate-scale-in relative w-full max-w-[min(94vw,680px)]"
				role="dialog"
				aria-modal="true"
				aria-label="Command Palette"
			>
				<div className="crt-window__shell">
					<div className="crt-window__bezel">
						<div className="crt-window__glass">
							{/* Header */}
							<div className="crt-window__head flex items-center justify-between px-4 py-2 sm:px-5">
								<div className="flex items-center gap-2">
									<span className="crt-status-led" />
									<span className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#a9ffbf]/75 sm:text-[11px]">
										COMMAND BUS
									</span>
								</div>
								<span className="hidden text-[9px] uppercase tracking-[0.32em] text-[#7ee59a]/45 sm:inline">
									INDEX {filteredCommands.length}
								</span>
							</div>

							{/* Search Input */}
							<div className="crt-window__search px-4 py-3 sm:px-5">
								<div className="flex items-center gap-3">
									<span className="text-lg text-[#8cf8ff] [text-shadow:0_0_9px_rgba(140,248,255,0.6)]">
										⌘
									</span>
									<input
										ref={inputRef}
										type="text"
										value={searchQuery}
										onChange={(e) =>
											setSearchQuery(e.target.value)
										}
										placeholder="Type a command or search..."
										aria-label="Search commands"
										className="min-w-0 flex-1 bg-transparent text-sm font-medium text-[#dcffd6] outline-none placeholder:text-[#8fcf99]/45 sm:text-base max-sm:text-[16px]"
										style={{
											caretColor:
												"rgba(140,248,255,0.95)",
											textShadow:
												"0 0 7px rgba(220,255,214,0.42), 0 0 18px rgba(91,255,136,0.14)",
										}}
										autoComplete="off"
										autoCorrect="off"
										autoCapitalize="off"
										spellCheck="false"
									/>
									{searchQuery && (
										<button
											type="button"
											onClick={() => setSearchQuery("")}
											className="crt-command-clear"
										>
											clear
										</button>
									)}
								</div>
							</div>

							{/* Command List */}
							<div
								ref={listRef}
								className="crt-window__list max-h-[300px] overflow-y-auto px-2 py-2 sm:max-h-[336px] sm:px-3"
							>
								{filteredCommands.length === 0 ? (
									<div className="px-3 py-7 text-center text-sm text-[#8fcf99]/65 sm:px-4">
										{`No commands found matching "${searchQuery}"`}
									</div>
								) : (
									filteredCommands.map((command, index) => (
										<div
											key={command.id}
											onClick={() => command.action()}
											className={`crt-command-row group flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 transition-all duration-150 sm:px-4 ${
												selectedIndex === index
													? "is-selected"
													: ""
											}`}
										>
											{/* Icon */}
											<div className="crt-command-icon flex h-7 w-7 flex-shrink-0 items-center justify-center rounded border text-sm sm:h-8 sm:w-8 sm:text-base">
												{command.icon}
											</div>

											{/* Command Info */}
											<div className="flex flex-1 flex-col gap-0.5">
												<div className="flex items-center justify-between">
													<span className="font-mono text-sm font-semibold text-[#caffbd] sm:text-base">
														{command.label}
													</span>
													{index < 6 && (
														<span className="crt-command-shortcut text-[10px]">
															{index === 0
																? "↵"
																: `⌘${index + 1}`}
														</span>
													)}
												</div>
												<span className="text-[#8fcf99]/68 text-[11px] sm:text-xs">
													{command.description}
												</span>
											</div>

											{/* Arrow indicator */}
											<div
												className={`flex-shrink-0 text-lg text-[#8cf8ff] transition-all duration-150 [text-shadow:0_0_8px_rgba(140,248,255,0.48)] ${
													selectedIndex === index
														? "translate-x-0.5 opacity-100"
														: "opacity-0 group-hover:opacity-60"
												}`}
											>
												→
											</div>
										</div>
									))
								)}
							</div>

							{/* Footer */}
							<div className="crt-window__footer flex items-center justify-between gap-3 px-3 py-1.5 text-[10px] sm:px-4 sm:py-2 sm:text-xs">
								<div className="flex items-center gap-3">
									<span className="flex items-center gap-1">
										<kbd className="crt-command-kbd">
											↑↓
										</kbd>
										to navigate
									</span>
									<span className="flex items-center gap-1">
										<kbd className="crt-command-kbd">↵</kbd>
										to select
									</span>
								</div>
								<span className="flex items-center gap-1">
									<kbd className="crt-command-kbd">esc</kbd>
									to close
								</span>
							</div>
						</div>
					</div>

					<div className="crt-window__deck">
						<div className="crt-brand-plate">CMD INDEX</div>
						<div className="crt-vent-slots" aria-hidden="true">
							<span />
							<span />
							<span />
							<span />
						</div>
						<button
							type="button"
							onClick={onClose}
							className="crt-power-button"
							aria-label="Close command palette"
						>
							<span />
						</button>
					</div>
				</div>
			</div>
		</div>
	);
}
