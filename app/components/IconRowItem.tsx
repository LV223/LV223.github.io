"use client";

import { useState } from "react";
import Image from "next/image";

export type IconSize = "desktop" | "mobile";

export interface IconRowItemProps {
	image: string;
	alt: string;
	hoverGif?: string;
	onClick: () => void;
	size?: IconSize;
	onHoverChange?: (alt: string, isHovered: boolean) => void;
}

const SIZE_CONFIG = {
	desktop: {
		wrapper: "5rem",
		gap: "0.5rem",
		imageSizes: "80px",
		roundedOuter: "rounded-2xl",
		roundedImage: "rounded-lg",
		roundedTooltip: "rounded-lg",
		tooltipText: "text-[10px]",
		tooltipX: "mx-1",
		tooltipBorder: "border-white/20",
		pressedScale: "scale-[0.88]",
		hoverShadow:
			"hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_10px_20px_rgba(56,189,248,0.22)]",
		highlightTop: "top-1",
		highlightHeight: "h-2",
	},
	mobile: {
		wrapper: "4rem",
		gap: "0.25rem",
		imageSizes: "64px",
		roundedOuter: "rounded-xl",
		roundedImage: "rounded-md",
		roundedTooltip: "rounded-md",
		tooltipText: "text-[9px]",
		tooltipX: "mx-0.5",
		tooltipBorder: "border-white/15",
		pressedScale: "scale-[0.85]",
		hoverShadow:
			"hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_6px_14px_rgba(56,189,248,0.22)]",
		highlightTop: "top-0.5",
		highlightHeight: "h-1.5",
	},
} as const;

export function IconRowItem({
	image,
	alt,
	hoverGif,
	onClick,
	onHoverChange,
	size = "desktop",
}: IconRowItemProps) {
	const [isHovered, setIsHovered] = useState(false);
	const [isPressed, setIsPressed] = useState(false);
	const cfg = SIZE_CONFIG[size];
	const isEmail = alt === "Email";

	const handleClick = () => {
		if (isEmail) {
			setIsPressed(true);
			setTimeout(() => setIsPressed(false), 300);
		}
		onClick();
	};

	return (
		<div
			className="group relative"
			style={{
				width: cfg.wrapper,
				flexShrink: 0,
				display: "flex",
				flexDirection: "column",
				gap: cfg.gap,
				alignItems: "center",
				...(size === "mobile" ? { scrollSnapAlign: "start" as const } : {}),
			}}
			onMouseEnter={() => {
				setIsHovered(true);
				onHoverChange?.(alt, true);
			}}
			onMouseLeave={() => {
				setIsHovered(false);
				onHoverChange?.(alt, false);
			}}
		>
			<div
				className={`relative overflow-hidden border border-slate-500/45 bg-gradient-to-b from-[#eef3f9] to-[#c3cdda] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_3px_rgba(15,23,42,0.28)] transition-all duration-200 hover:scale-105 hover:border-sky-400/70 dark:border-slate-600/70 dark:from-[#252d38] dark:to-[#151b24] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_8px_rgba(0,0,0,0.5)] dark:hover:border-sky-400/60 ${cfg.roundedOuter} ${cfg.hoverShadow} ${
					isPressed
						? `${cfg.pressedScale} shadow-[inset_0_4px_8px_rgba(15,23,42,0.35),inset_0_2px_4px_rgba(255,255,255,0.4)] duration-75 dark:shadow-[inset_0_4px_10px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.08)]`
						: ""
				}`}
				style={{
					width: cfg.wrapper,
					height: cfg.wrapper,
					position: "relative",
				}}
			>
				<div
					className={`plastic-grain pointer-events-none absolute inset-0 z-[1] ${cfg.roundedOuter}`}
				/>
				<div className={`pointer-events-none absolute inset-x-2 z-[2] rounded-full bg-white/45 blur-sm dark:bg-white/10 ${cfg.highlightTop} ${cfg.highlightHeight}`} />
				<div className={`absolute inset-0 ${cfg.roundedImage} overflow-hidden m-1.5 transition-transform duration-200 ${
						isPressed
							? "scale-90"
							: "group-hover:scale-105"
					}`}>
					<Image
						src={isHovered && hoverGif ? hoverGif : image}
						alt={alt}
						fill
						className="object-cover"
						sizes={cfg.imageSizes}
						priority
					/>
				</div>

				<button
					onClick={handleClick}
					className={`absolute inset-0 z-10 ${cfg.roundedOuter}`}
					aria-label={isEmail ? "Copy Email" : alt}
				/>

				{/* Ripple effect for Email */}
				{isEmail && isPressed && (
					<span
						className={`animate-jelly absolute inset-0 z-10 border-2 border-rose-400/40 ${cfg.roundedOuter}`}
					/>
				)}
			</div>

			{/* Hover tooltip */}
			<div
				className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 transition-all duration-150 ${
					isHovered ? "opacity-100" : "opacity-0"
				}`}
			>
				<div
					className={`${cfg.tooltipX} ${cfg.roundedTooltip} border ${cfg.tooltipBorder} bg-black/70 px-1.5 py-0.5 text-center ${cfg.tooltipText} font-semibold leading-tight text-white shadow-[0_2px_4px_rgba(0,0,0,0.3)] backdrop-blur-sm`}
				>
					{isEmail ? "Copy Email" : alt}
				</div>
			</div>
		</div>
	);
}
