import allPosts from "@/lib/posts";
import type { SearchResult } from "./types";

// Search function for context posts
export function searchPosts(query: string): SearchResult[] {
	if (!query.trim()) return [];

	const queryLower = query.toLowerCase();

	return allPosts
		.map((post) => {
			const titleLower = post.title.toLowerCase();
			const summaryLower = post.summary.toLowerCase();

			let score = 0;

			// Exact title match (highest priority)
			if (titleLower === queryLower) score += 100;
			// Title starts with query
			else if (titleLower.startsWith(queryLower)) score += 80;
			// Title contains query
			else if (titleLower.includes(queryLower)) score += 60;

			// Summary contains query
			if (summaryLower.includes(queryLower)) score += 40;

			// Fuzzy match for title
			if (score === 0) {
				let textIndex = 0;
				let fuzzyScore = 0;
				for (const char of queryLower) {
					const foundIndex = titleLower.indexOf(char, textIndex);
					if (foundIndex === -1) {
						fuzzyScore = 0;
						break;
					}
					fuzzyScore += 10;
					textIndex = foundIndex + 1;
				}
				score += fuzzyScore;
			}

			return { post, score };
		})
		.filter(({ score }) => score > 0)
		.sort((a, b) => b.score - a.score)
		.slice(0, 8);
}

// Available sections for navigation
export const SECTIONS: Record<
	string,
	{ icon: string; path: string; description: string }
> = {
	home: { icon: "🏠", path: "/", description: "Homepage" },
	context: { icon: "📝", path: "/context", description: "Context posts" },
};

export const COMMANDS: Record<
	string,
	{ description: string; action: () => string | null }
> = {
	help: {
		description: "Show available commands",
		action: () => null,
	},
	context: {
		description: "Navigate to context",
		action: () => null,
	},
	search: {
		description: "Search context posts (usage: search <query>)",
		action: () => null,
	},
	ls: {
		description: "List available sections",
		action: () => null,
	},
	dir: {
		description: "List available sections (Windows style)",
		action: () => null,
	},
	cd: {
		description: "Navigate to section (usage: cd <section>)",
		action: () => null,
	},
	pwd: {
		description: "Show current location",
		action: () => null,
	},
	goto: {
		description: "Go to specific post (usage: goto <slug>)",
		action: () => null,
	},
	back: {
		description: "Return to previous page",
		action: () => null,
	},
	home: {
		description: "Go to homepage",
		action: () => null,
	},
	clear: {
		description: "Clear terminal",
		action: () => null,
	},
	exit: {
		description: "Close terminal",
		action: () => null,
	},
	ai: {
		description:
			"Run in-browser AI (usage: ai, ai <question>, ai load)",
		action: () => null,
	},
	theme: {
		description:
			"Change terminal color theme (usage: theme, theme <name>)",
		action: () => null,
	},
};

// Terminal color themes — selectable via the in-terminal `theme <name>` command.
// (Live in ./theme so non-terminal components can follow the persisted theme
// without pulling this full data module, which imports allPosts.)
export { TERMINAL_THEME_STORAGE_KEY, TERMINAL_THEMES, getStoredTerminalTheme } from "./theme";

// ASCII art for "MU-TH-UR 6000" — 1980s BBS/ANSI-style block lettering
// (box-drawing glyphs), two stacked blocks so the full name fits the
// terminal width. Rendered compact via [data-art] CSS.
// Colors reference the active terminal theme's own tokens (see ./theme and
// crt-terminal.css) with a subtle accent→boot→fg banding cycle, so the
// banner stays inside whatever phosphor the user has selected.
const ART_BANDING = [
	"var(--term-accent)",
	"var(--term-boot)",
	"var(--term-fg)",
] as const;
export const WELCOME_ART_LINES = [
	{ text: "███╗   ███╗██╗   ██╗      ████████╗      ██╗  ██╗      ██╗   ██╗██████╗ ", color: ART_BANDING[0] },
	{ text: "████╗ ████║██║   ██║      ╚══██╔══╝      ██║  ██║      ██║   ██║██╔══██╗", color: ART_BANDING[1] },
	{ text: "██╔████╔██║██║   ██║██████   ██║   █████████████║████████║   ██║██████╔╝", color: ART_BANDING[2] },
	{ text: "██║╚██╔╝██║██║   ██║╚════╝   ██║   ╚════╝██╔══██║╚════╝██║   ██║██╔══██╗", color: ART_BANDING[0] },
	{ text: "██║ ╚═╝ ██║╚██████╔╝         ██║         ██║  ██║      ╚██████╔╝██║  ██║", color: ART_BANDING[1] },
	{ text: "╚═╝     ╚═╝ ╚═════╝          ╚═╝         ╚═╝  ╚═╝       ╚═════╝ ╚═╝  ╚═╝", color: ART_BANDING[2] },
	{ text: "", color: ART_BANDING[2] },
	{ text: " ██████╗  ██████╗  ██████╗  ██████╗ ", color: ART_BANDING[0] },
	{ text: "██╔═══██╗██╔═══██╗██╔═══██╗██╔═══██╗", color: ART_BANDING[1] },
	{ text: "██║   ██║██║   ██║██║   ██║██║   ██║", color: ART_BANDING[2] },
	{ text: "██║▄▄ ██║██║   ██║██║   ██║██║   ██║", color: ART_BANDING[0] },
	{ text: "╚██████╔╝╚██████╔╝╚██████╔╝╚██████╔╝", color: ART_BANDING[1] },
	{ text: " ╚═════╝  ╚═════╝  ╚═════╝  ╚═════╝ ", color: ART_BANDING[2] },
];

// Boot sequence messages — USCSS Prometheus system initialization
export const BOOT_SEQUENCE = [
	{ content: "WEYLAND INDUSTRIES — MU-TH-UR 6000 MAINFRAME", delay: 50 },
	{ content: "Initializing Mother core processes...", delay: 75 },
	{ content: "Loading Engineer linguistic database...", delay: 60 },
	{ content: "Decrypting LV-223 transmission logs...", delay: 90 },
	{ content: "Establishing link to ship systems...", delay: 100 },
	{ content: "Verifying expedition archive integrity...", delay: 125 },
];

// Glitch characters for matrix effect
export const GLITCH_CHARS = "!<>-_\\/[]{}—=+*^?#@$%&~";

export const MAX_LINES = 500;
