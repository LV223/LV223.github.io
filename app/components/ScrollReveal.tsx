"use client";

import { useEffect, useRef, useState, ReactNode } from "react";

interface ScrollRevealProps {
	children: ReactNode;
	className?: string;
	delay?: number;
	direction?: "up" | "down" | "left" | "right";
	duration?: number;
	threshold?: number;
}

export function ScrollReveal({
	children,
	className = "",
	delay = 0,
	direction = "up",
	duration = 0.6,
	threshold = 0.1,
}: ScrollRevealProps) {
	const ref = useRef<HTMLDivElement>(null);
	const [mounted, setMounted] = useState(false);
	const [isVisible, setIsVisible] = useState(false);

	useEffect(() => {
		setMounted(true);

		// Respect reduced-motion: never hide content.
		const prefersReduced = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;
		if (prefersReduced) {
			setIsVisible(true);
			return;
		}

		const observer = new IntersectionObserver(
			([entry]) => {
				if (entry.isIntersecting) {
					setIsVisible(true);
					observer.unobserve(entry.target);
				}
			},
			{ threshold },
		);

		if (ref.current) {
			observer.observe(ref.current);
		}

		return () => {
			if (ref.current) {
				observer.unobserve(ref.current);
			}
		};
	}, [threshold]);

	const getInitialTransform = () => {
		switch (direction) {
			case "up":
				return "translateY(30px)";
			case "down":
				return "translateY(-30px)";
			case "left":
				return "translateX(30px)";
			case "right":
				return "translateX(-30px)";
			default:
				return "translateY(30px)";
		}
	};

	// SSR / no-JS / reduced-motion: content is visible. Only after mount
	// (and when motion is allowed) do we start hidden and reveal on scroll.
	const hidden = mounted && !isVisible;

	return (
		<div
			ref={ref}
			className={className}
			style={
				hidden
					? {
							opacity: 0,
							transform: getInitialTransform(),
							transition: `opacity ${duration}s cubic-bezier(0.34, 1.56, 0.64, 1) ${delay}s, transform ${duration}s cubic-bezier(0.34, 1.56, 0.64, 1) ${delay}s`,
						}
					: { opacity: 1, transform: "none" }
			}
		>
			{children}
		</div>
	);
}
