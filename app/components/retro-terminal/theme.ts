// Terminal color themes — selectable via the in-terminal `theme <name>` command.
// Kept in a lightweight module (no posts/data imports) so any component can
// follow the persisted theme without pulling the full terminal data module.
export const TERMINAL_THEME_STORAGE_KEY = "lv223-terminal-theme";

export const TERMINAL_THEMES: Record<string, { label: string; description: string }> = {
	phosphor: { label: "Phosphor Green", description: "Classic green CRT" },
	amber: { label: "Amber", description: "Warm amber monochrome" },
	ibm: { label: "IBM Cyan", description: "Cool blue phosphor" },
	dracula: { label: "Dracula", description: "Midnight purple + neon" },
	mono: { label: "Mono", description: "Minimal white/grey" },
};

export function getStoredTerminalTheme(): string {
	if (typeof window === "undefined") return "phosphor";
	const stored = window.localStorage.getItem(TERMINAL_THEME_STORAGE_KEY);
	return stored && TERMINAL_THEMES[stored] ? stored : "phosphor";
}