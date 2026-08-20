import allPosts from "@/lib/posts";

export interface TerminalLine {
	type: "input" | "output" | "error" | "system" | "search-result" | "boot";
	content: string;
	href?: string;
	color?: string;
	isAnimated?: boolean;
	isArt?: boolean;
	/** True for the streaming AI answer line — rendered with the minimal
	 * terminal markdown renderer instead of plain text. */
	isAiResponse?: boolean;
}

export interface SearchResult {
	post: (typeof allPosts)[0];
	score: number;
}

export interface RetroTerminalProps {
	isOpen: boolean;
	onClose: () => void;
	/**
	 * When "inline", renders the terminal without the fixed overlay, backdrop,
	 * and slide animations — suitable for embedding directly into page content.
	 * @default "modal"
	 */
	variant?: "modal" | "inline";
	/**
	 * When true, renders the power button in green "active/on" state.
	 * Used when the terminal is the toggled-to display mode.
	 * @default false
	 */
	active?: boolean;
}
