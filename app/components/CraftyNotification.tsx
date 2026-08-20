"use client";

import Image from "next/image";
import { useEffect, useState, useCallback } from "react";
import { createPortal } from "react-dom";

interface CraftyNotificationProps {
	show: boolean;
	onHide: () => void;
	command?: string;
	header?: string;
	headerLabel?: string;
	responseTitle?: string;
	responseBody?: string;
	brand?: string;
	gifSrc?: string;
	onGifClick?: () => void;
	durationMs?: number;
}

type Phase = "enter" | "typing" | "response" | "idle" | "exit";

export function CraftyNotification({
	show,
	onHide,
	command = "pbcopy < contact.mail",
	header = "MAIL BUS",
	headerLabel = "CLIPBOARD",
	responseTitle = "COPY OK",
	responseBody = "",
	brand = "COPY OK",
	gifSrc,
	onGifClick,
	durationMs = 4400,
}: CraftyNotificationProps) {
	const [phase, setPhase] = useState<Phase>("enter");
	const [typedChars, setTypedChars] = useState(0);
	const [responseVisible, setResponseVisible] = useState(false);
	const [progress, setProgress] = useState(0);
	const [isHovered, setIsHovered] = useState(false);

	const commandText = command;

	const close = useCallback(() => {
		setPhase("exit");
		setTimeout(() => {
			onHide();
		}, 200);
	}, [onHide]);

	const reset = useCallback(() => {
		setPhase("enter");
		setTypedChars(0);
		setResponseVisible(false);
		setProgress(0);
	}, []);

	// Entrance → start typing (doubled)
	useEffect(() => {
		if (!show) {
			reset();
			return;
		}

		const enterTimer = setTimeout(() => setPhase("typing"), 150);
		return () => clearTimeout(enterTimer);
	}, [show, reset]);

	// Typing animation (character by character, 2x speed)
	useEffect(() => {
		if (phase !== "typing") return;

		if (typedChars < commandText.length) {
			const timer = setTimeout(() => {
				setTypedChars((c) => c + 1);
			}, 18);
			return () => clearTimeout(timer);
		} else {
			// Typing done → show response after a brief pause (doubled)
			const doneTimer = setTimeout(() => setPhase("response"), 150);
			return () => clearTimeout(doneTimer);
		}
	}, [phase, typedChars, commandText.length]);

	// Response → idle (after a beat, doubled)
	useEffect(() => {
		if (phase !== "response") return;

		const showTimer = setTimeout(() => setResponseVisible(true), 100);
		const idleTimer = setTimeout(() => setPhase("idle"), 1200);
		return () => {
			clearTimeout(showTimer);
			clearTimeout(idleTimer);
		};
	}, [phase]);

	// Progress bar + auto-dismiss (doubled)
	useEffect(() => {
		if (phase !== "idle") return;
		if (isHovered) return;

		const startTime = Date.now();
		const duration = durationMs;
		let raf: number;

		const tick = () => {
			const elapsed = Date.now() - startTime;
			const p = Math.min(elapsed / duration, 1);
			setProgress(p);

			if (p < 1) {
				raf = requestAnimationFrame(tick);
			} else {
				setPhase("exit");
				setTimeout(onHide, 800);
			}
		};

		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	}, [phase, onHide, isHovered, durationMs]);

	if (!show) return null;

	if (typeof document === "undefined") return null;

	const toastTransform =
		phase === "enter"
			? "translate-x-[120%] scale-90 opacity-0"
			: phase === "exit"
				? "translate-x-[120%] scale-90 opacity-0"
				: "translate-x-0 scale-100 opacity-100";

	const isActive = phase !== "enter" && phase !== "exit";

	return createPortal(
		<div className="fixed right-3 top-12 z-50 sm:right-6 sm:top-14">
			<div
				className={`transform transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${toastTransform}`}
				onMouseEnter={() => setIsHovered(true)}
				onMouseLeave={() => {
					setIsHovered(false);
					if (phase !== "enter" && phase !== "exit") close();
				}}
			>
				<div className="crt-window crt-window--mail w-[min(calc(100vw-1.5rem),22rem)]">
					<div className="crt-window__shell">
						<div className="crt-window__bezel">
							<div className="crt-window__glass">
								<div className="crt-window__head flex items-center justify-between px-3 py-1.5 sm:px-4">
									<div className="flex min-w-0 items-center gap-2">
										<span className="crt-status-led" />
										<span className="truncate text-[9px] font-semibold uppercase tracking-[0.26em] text-[#a9ffbf]/75">
											{header}
										</span>
									</div>
									<span className="text-[8px] uppercase tracking-[0.24em] text-[#7ee59a]/45">
										{headerLabel}
									</span>
								</div>

								<div className="crt-window__body px-3 py-3 sm:px-4 sm:py-4">
									<div className="font-mono text-[12px] leading-relaxed sm:text-sm">
										<span className="text-[#8cf8ff] [text-shadow:0_0_8px_rgba(140,248,255,0.55)]">
											$
										</span>
										<span className="text-[#dcffd6] [text-shadow:0_0_7px_rgba(220,255,214,0.42),0_0_18px_rgba(91,255,136,0.14)]">
											{" "}
											{commandText.slice(0, typedChars)}
										</span>
										{phase === "typing" && (
											<span className="crt-mail-cursor" />
										)}
										{phase !== "typing" && isActive && (
											<span className="crt-mail-cursor crt-mail-cursor--idle" />
										)}
									</div>

								<div
									className={`mt-2.5 flex min-w-0 items-start gap-2 font-mono text-[12px] leading-relaxed transition-all duration-[150ms] ease-[cubic-bezier(0.34,1.56,0.64,1)] sm:text-sm ${
											responseVisible
												? "translate-y-0 opacity-100"
												: "translate-y-1 opacity-0"
										}`}
									>
										<svg
											className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-[#85ff8d] [filter:drop-shadow(0_0_5px_rgba(133,255,141,0.62))]"
											viewBox="0 0 16 16"
											fill="none"
											stroke="currentColor"
											strokeWidth={2.5}
											strokeLinecap="round"
											strokeLinejoin="round"
											aria-hidden="true"
										>
											<polyline points="3 9 6 12 13 5" />
										</svg>
										<div className="min-w-0">
											<div className="text-[#caffbd] [text-shadow:0_0_7px_rgba(202,255,189,0.44),0_0_18px_rgba(91,255,136,0.12)]">
												{responseTitle}
											</div>
											<div className="truncate text-[#8cf8ff]/80 [text-shadow:0_0_8px_rgba(140,248,255,0.32)]">
												{responseBody}
											</div>
										</div>
									</div>

									{gifSrc && (
									<div
										className={`mt-3 transition-all duration-[200ms] ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
												responseVisible
													? "translate-y-0 scale-100 opacity-100"
													: "translate-y-2 scale-95 opacity-0"
											}`}
										>
											<button
												type="button"
												onClick={onGifClick}
												className="block w-full cursor-pointer border-0 bg-transparent p-0"
											>
												<div className="overflow-hidden rounded-lg border border-[#7ee59a]/30 shadow-[0_0_14px_rgba(126,229,154,0.12),inset_0_0_8px_rgba(0,0,0,0.5)]">
													<div className="relative aspect-[3/2] w-full">
														<Image
															src={gifSrc}
															alt="Melee AI"
															fill
															className="object-cover"
															unoptimized
														/>
													</div>
												</div>
											</button>
										</div>
									)}
								</div>

								<div className="crt-window__progress">
									<div
										style={{ width: `${progress * 100}%` }}
									/>
								</div>
							</div>
						</div>

						<div className="crt-window__deck">
							<div className="crt-brand-plate">{brand}</div>
							<div className="crt-vent-slots" aria-hidden="true">
								<span />
								<span />
								<span />
							</div>
							<div className="crt-mail-led" aria-hidden="true" />
						</div>
					</div>
				</div>
			</div>
		</div>,
		document.body
	);
}
