import { useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import allPosts from "@/lib/posts";
import { MODEL_DISPLAY_NAME } from "@/context/WebLLMContext";
import { trimHistory } from "@/lib/chatHistory";
import {
	COMMANDS,
	SECTIONS,
	TERMINAL_THEMES,
	searchPosts,
} from "./data";
import type { SearchResult, TerminalLine } from "./types";

export interface TerminalCommandDeps {
	isAiMode: boolean;
	isGenerating: boolean;
	isModelLoaded: boolean;
	isSupported: boolean;
	isLoading: boolean;
	searchResults: SearchResult[];
	currentPath: string;
	terminalTheme: string;
	setLines: (update: TerminalLine[] | ((prev: TerminalLine[]) => TerminalLine[])) => void;
	setIsAiMode: (v: boolean) => void;
	setIsGenerating: (v: boolean) => void;
	setSearchResults: (v: SearchResult[]) => void;
	setCurrentPath: (v: string) => void;
	setHistory: (v: string[] | ((prev: string[]) => string[])) => void;
	setHistoryIndex: (v: number) => void;
	onClose: () => void;
	loadModel: () => void;
	unloadModel: () => void;
	/** Interrupts the engine-side generation (no terminal state changes). */
	stopGeneration: () => void;
	/** Cancels a pending rAF token-batch flush (owned by RetroTerminal). */
	cancelPendingFlush: () => void;
	/** Mirrors whether a generation turn is active — gates token batching so
	 * late tokens after an abort are dropped instead of streaming into a
	 * closed terminal. */
	generationActiveRef: { current: boolean };
	chatWithSiteContext: (
		messages: { role: string; content: string }[],
		onToken: (token: string) => void,
		onSources: (sources: string[]) => void,
	) => Promise<string>;
	aiSessionHistory: { current: { role: string; content: string }[] };
	batchedAppendToken: (token: string) => void;
	applyTerminalTheme: (name: string) => void;
}

export function useTerminalCommands(deps: TerminalCommandDeps) {
	const router = useRouter();
	const {
		isAiMode,
		isGenerating,
		isModelLoaded,
		isSupported,
		isLoading,
		searchResults,
		currentPath,
		terminalTheme,
		setLines,
		setIsAiMode,
		setIsGenerating,
		setSearchResults,
		setCurrentPath,
		setHistory,
		setHistoryIndex,
		onClose,
		loadModel,
		unloadModel,
		stopGeneration,
		cancelPendingFlush,
		generationActiveRef,
		chatWithSiteContext,
		aiSessionHistory,
		batchedAppendToken,
		applyTerminalTheme,
	} = deps;

	// Generation token: bumped on every turn start and on abort. A settled
	// .then/.catch compares against it and skips all state mutations when the
	// turn was superseded (aborted, terminal closed) — this is what prevents
	// dangling history entries and late renders.
	const genTokenRef = useRef(0);
	// Index of the "🔍 Searching..." status line for the current turn, so the
	// sources callback can target it exactly (no fragile string scanning).
	const statusLineIdxRef = useRef<number | null>(null);

	const runAiQuery = useCallback(
		(query: string, searchingLabel: string) => {
			const trimmedQuery = query.trim();
			if (!trimmedQuery) return;

			const genToken = ++genTokenRef.current;
			generationActiveRef.current = true;
			statusLineIdxRef.current = null;

			aiSessionHistory.current.push({
				role: "user",
				content: trimmedQuery,
			});

			setIsGenerating(true);

			setLines((prev) => {
				statusLineIdxRef.current = prev.length;
				return [
					...prev,
					{
						type: "system",
						content: `🔍 ${searchingLabel}`,
						color: "#06b6d4",
					},
					{ type: "output" as const, content: "", isAiResponse: true },
				];
			});

			chatWithSiteContext(
				aiSessionHistory.current,
				(token) => {
					batchedAppendToken(token);
				},
				(sources) => {
					setLines((prev) => {
						const idx = statusLineIdxRef.current;
						if (idx === null || idx < 0 || idx >= prev.length) {
							return prev;
						}
						const copy = [...prev];
						copy[idx] = {
							...copy[idx],
							content:
								sources.length === 0
									? "📄 Answering from site identity (no retrieval needed)."
									: `📄 Found ${sources.length} source${sources.length === 1 ? "" : "s"}: ${
											sources.length > 5
												? sources.slice(0, 5).join(", ") + ` +${sources.length - 5} more`
												: sources.join(", ")
										}`,
							color: "#059669",
						};
						return copy;
					});
				},
			)
				.then((fullResponse) => {
					if (genToken !== genTokenRef.current) return;
					aiSessionHistory.current.push({
						role: "assistant",
						content: fullResponse,
					});
					// Token-aware history budget (both chat paths share this).
					aiSessionHistory.current = trimHistory(
						aiSessionHistory.current,
					);
					generationActiveRef.current = false;
					statusLineIdxRef.current = null;
					setIsGenerating(false);
				})
				.catch((err) => {
					if (genToken !== genTokenRef.current) return;
					setLines((prev) => [
						...prev,
						{
							type: "error",
							content: `[AI Error] ${err.message || err}`,
						},
					]);
					// Drop the unanswered user turn so the next exchange starts
					// from a consistent history.
					aiSessionHistory.current.pop();
					generationActiveRef.current = false;
					statusLineIdxRef.current = null;
					setIsGenerating(false);
				});
		},
		[
			aiSessionHistory,
			batchedAppendToken,
			chatWithSiteContext,
			generationActiveRef,
			setIsGenerating,
			setLines,
		],
	);

	// Abort the in-flight turn and clean up ALL of its side effects: bump the
	// generation token (settled .then/.catch become no-ops), interrupt the
	// engine, drop the dangling user turn, cancel the token batch, and release
	// the generating lock. Safe to call when idle.
	const abortGeneration = useCallback(() => {
		genTokenRef.current++;
		stopGeneration();
		generationActiveRef.current = false;
		statusLineIdxRef.current = null;
		cancelPendingFlush();
		setIsGenerating(false);
		if (aiSessionHistory.current.length > 0) {
			const last = aiSessionHistory.current[aiSessionHistory.current.length - 1];
			if (last.role === "user") {
				aiSessionHistory.current.pop();
			}
		}
	}, [
		aiSessionHistory,
		cancelPendingFlush,
		generationActiveRef,
		setIsGenerating,
		stopGeneration,
	]);

	return {
		abortGeneration,
		executeCommand: useCallback(
			(cmd: string) => {
				const trimmedCmd = cmd.trim().toLowerCase();

				// Add input line
				setLines((prev) => [
					...prev,
					{
						type: "input",
						content: isAiMode ? `ai > ${cmd}` : `> ${cmd}`,
					},
				]);

				if (!trimmedCmd) return;

				// Handle commands while in AI mode
				if (isAiMode) {
					if (trimmedCmd === "exit" || trimmedCmd === "quit") {
						setIsAiMode(false);
						setLines((prev) => [
							...prev,
							{
								type: "system",
								content: "Exited AI Interactive Mode.",
							},
						]);
						return;
					}
					if (trimmedCmd === "clear") {
						setLines([]);
						return;
					}
					if (trimmedCmd === "stop") {
						abortGeneration();
						setLines((prev) => [
							...prev,
							{
								type: "system",
								content: "Generation stopped.",
								color: "#f59e0b",
							},
						]);
						return;
					}
					if (trimmedCmd === "new") {
						aiSessionHistory.current = [];
						setLines((prev) => [
							...prev,
							{
								type: "system",
								content:
									"New session started. Conversation memory cleared.",
								color: "#059669",
							},
						]);
						return;
					}

					if (isGenerating) return;
					runAiQuery(cmd, "Searching your site content with AI...");
					return;
				}

				// Add to history
				setHistory((prev) => [...prev, trimmedCmd]);
				setHistoryIndex(-1);

				// Check if it's a number selection for search results
				const num = parseInt(trimmedCmd, 10);
				if (!isNaN(num) && num > 0 && num <= searchResults.length) {
					const selected = searchResults[num - 1];
					if (selected) {
						onClose();
						router.push(`/context/${selected.post._meta.path}`);
						setSearchResults([]);
						return;
					}
				}

				// Handle commands
				if (trimmedCmd === "help") {
					const helpText = Object.entries(COMMANDS)
						.map(
							([name, { description }]) =>
								`  ${name.padEnd(12)} ${description}`,
						)
						.join("\n");
					setLines((prev) => [
						...prev,
						{ type: "output", content: "Available commands:" },
						{ type: "output", content: helpText },
						{ type: "output", content: "" },
						{
							type: "output",
							content: "AI Model Commands:",
						},
						{
							type: "output",
							content:
								"  ai load             - Load the in-browser model (~350MB, fast and light)",
						},
						{
							type: "output",
							content:
								"  ai unload           - Unload active model and free WebGPU memory",
						},
						{
							type: "output",
							content:
								"  ai status           - Show model status and WebGPU support",
						},
						{
							type: "output",
							content:
								'  ai help             - Full AI command reference and usage',
						},
						{
							type: "output",
							content:
								"  ai stop             - Stop the current generation",
						},
						{
							type: "output",
							content:
								"  ai new              - Reset the conversation session",
						},
						{ type: "output", content: "" },
						{
							type: "output",
							content: "Appearance:",
						},
						{
							type: "output",
							content: "  theme               - List available color themes",
						},
						{
							type: "output",
							content: "  theme <name>       - Apply a color theme (e.g. amber, synthwave)",
						},
					]);
				} else if (trimmedCmd === "ls" || trimmedCmd === "dir") {
					// List available sections
					const sectionLines = [
						{ type: "output" as const, content: "Available sections:" },
						{ type: "output" as const, content: "" },
						...Object.entries(SECTIONS).map(
							([name, { icon, description }]) => ({
								type: "output" as const,
								content: `  ${icon}  ${name.padEnd(10)} ${description}`,
							}),
						),
						{ type: "output" as const, content: "" },
						{
							type: "output" as const,
							content: 'Use "cd <section>" to navigate',
						},
					];
					setLines((prev) => [...prev, ...sectionLines]);
				} else if (trimmedCmd.startsWith("cd ")) {
					// Change directory
					const section = trimmedCmd.slice(3).trim().toLowerCase();
					if (!section) {
						setLines((prev) => [
							...prev,
							{ type: "error", content: "Usage: cd <section>" },
							{ type: "output", content: "Available sections:" },
							...Object.entries(SECTIONS).map(
								([name, { icon, description }]) => ({
									type: "output" as const,
									content: `  ${icon}  ${name.padEnd(10)} ${description}`,
								}),
							),
						]);
					} else if (SECTIONS[section]) {
						setCurrentPath(SECTIONS[section].path);
						onClose();
						router.push(SECTIONS[section].path);
					} else {
						setLines((prev) => [
							...prev,
							{
								type: "error",
								content: `Section not found: ${section}`,
							},
							{ type: "output", content: "Available sections:" },
							...Object.entries(SECTIONS).map(
								([name, { icon, description }]) => ({
									type: "output" as const,
									content: `  ${icon}  ${name.padEnd(10)} ${description}`,
								}),
							),
						]);
					}
				} else if (trimmedCmd === "cd") {
					setLines((prev) => [
						...prev,
						{ type: "error", content: "Usage: cd <section>" },
						{ type: "output", content: "Example: cd context" },
					]);
				} else if (trimmedCmd === "pwd") {
					// Show current path
					const breadcrumb =
						currentPath === "/"
							? "~"
							: currentPath.split("/").filter(Boolean).join(" > ");
					setLines((prev) => [
						...prev,
						{
							type: "output",
							content: `Current location: /${breadcrumb}`,
						},
					]);
			} else if (trimmedCmd.startsWith("goto ")) {
				// Go to specific context post
				const slug = trimmedCmd.slice(5).trim();
				if (!slug) {
					setLines((prev) => [
						...prev,
						{ type: "error", content: "Usage: goto <slug>" },
						{ type: "output", content: "Example: goto matrix" },
					]);
				} else {
					const post = allPosts.find((p) => p._meta.path === slug);
					if (post) {
						setCurrentPath(`/context/${slug}`);
						onClose();
						router.push(`/context/${slug}`);
						} else {
							setLines((prev) => [
								...prev,
								{
									type: "error",
									content: `Post not found: ${slug}`,
								},
								{
									type: "output",
									content: "Use 'search <query>' to find posts",
								},
							]);
						}
					}
				} else if (trimmedCmd === "goto") {
					setLines((prev) => [
						...prev,
						{ type: "error", content: "Usage: goto <slug>" },
						{ type: "output", content: "Example: goto matrix" },
					]);
				} else if (trimmedCmd === "back") {
					// Navigate back
					onClose();
					router.back();
				} else if (trimmedCmd === "home") {
					// Go to homepage
					setCurrentPath("/");
					onClose();
					router.push("/");
				} else if (trimmedCmd === "clear") {
					setLines([]);
					setSearchResults([]);
				} else if (trimmedCmd === "exit") {
					onClose();
		} else if (trimmedCmd === "context") {
			onClose();
			router.push("/context");
			} else if (
				trimmedCmd.startsWith("search ") ||
				trimmedCmd === "search"
			) {
					const query = cmd.slice(6).trim();
					if (!query) {
						setLines((prev) => [
							...prev,
							{ type: "error", content: "Usage: search <query>" },
							{ type: "output", content: "Example: search AI" },
						]);
					} else {
						const results = searchPosts(query);
						setSearchResults(results);

						if (results.length === 0) {
							setLines((prev) => [
								...prev,
								{
									type: "output",
									content: `No results found for "${query}"`,
								},
							]);
						} else {
							const resultLines: TerminalLine[] = [
								{
									type: "output",
									content: `Found ${results.length} result${results.length === 1 ? "" : "s"} for "${query}":`,
								},
								{ type: "output", content: "" },
							];

							results.forEach(({ post, score }, index) => {
								const relevance =
									score >= 80
										? "★★★"
										: score >= 60
											? "★★☆"
											: "★☆☆";
								resultLines.push({
									type: "search-result",
									content: `  [${index + 1}] ${post.title} ${relevance}`,
									href: `/context/${post._meta.path}`,
								});
								resultLines.push({
									type: "output",
									content: `      ${post.summary.slice(0, 60)}${post.summary.length > 60 ? "..." : ""}`,
								});
								resultLines.push({ type: "output", content: "" });
							});

							resultLines.push({
								type: "output",
								content: "Type a number (1-8) to open a post.",
							});
							setLines((prev) => [...prev, ...resultLines]);
						}
					}
				} else if (trimmedCmd === "ai" || trimmedCmd === "ai interactive") {
					if (!isSupported) {
						setLines((prev) => [
							...prev,
							{
								type: "error",
								content:
									"WebGPU is not supported or enabled in this browser.",
							},
							{
								type: "output",
								content:
									"Please use desktop Google Chrome, Microsoft Edge, or Brave.",
							},
						]);
						return;
					}
					if (!isModelLoaded) {
						setLines((prev) => [
							...prev,
							{
								type: "system",
								content:
									`No model loaded. Downloading ${MODEL_DISPLAY_NAME} entirely to your browser cache...`,
								color: "#06b6d4",
							},
						]);
						loadModel();
					} else {
						setIsAiMode(true);
						setLines((prev) => [
							...prev,
							{
								type: "system",
								content: `Entered AI Interactive Mode with ${MODEL_DISPLAY_NAME}.`,
							},
							{
								type: "system",
								content:
									"Type your query below. Type 'exit' to return to CLI.",
							},
							{ type: "system", content: "" },
						]);
					}
				} else if (trimmedCmd.startsWith("ai ")) {
					const subcommand = trimmedCmd.slice(3).trim();
					if (subcommand === "help") {
						setLines((prev) => [
							...prev,
							{
								type: "output",
								content: "In-Browser AI CLI commands:",
							},
							{
								type: "output",
								content:
									"  ai                  - Enter interactive AI chat (loads LV223-0.5B default)",
							},
							{
								type: "output",
								content:
									"  ai <question>       - Ask one website-aware AI question",
							},
							{
								type: "output",
								content:
									"  ai load             - Load LV223-0.5B (~350MB, fast and light)",
							},
							{
								type: "output",
								content:
									"  ai unload           - Unload active model and free WebGPU memory",
							},
							{
								type: "output",
								content:
									"  ai status           - Show model status and WebGPU support",
							},
							{
								type: "output",
								content:
									"  ai stop             - Stop the current generation",
							},
							{
								type: "output",
								content:
									"  ai new              - Reset the conversation session",
							},
							{
								type: "output",
								content:
									"  ai chat/search ...  - Backward-compatible aliases for ai <question>",
							},
						]);
					} else if (subcommand === "status") {
						const statusText = isLoading
							? "Loading..."
							: isModelLoaded
								? "Ready"
								: "Not loaded";
						setLines((prev) => [
							...prev,
							{
								type: "output",
								content: `AI Status: ${statusText}`,
								color: isModelLoaded ? "#059669" : "#f59e0b",
							},
							{
								type: "output",
								content: `  Model: ${MODEL_DISPLAY_NAME} · Session: ${aiSessionHistory.current.length} msgs (~${Math.round(
									aiSessionHistory.current.reduce((sum, m) => sum + m.content.length, 0) / 3.5,
								)} tok)`,
							},
						]);
					} else if (subcommand === "unload") {
						unloadModel();
						setLines((prev) => [
							...prev,
							{
								type: "system",
								content:
									"Model successfully unloaded. WebGPU memory freed.",
							},
						]);
					} else if (subcommand === "load" || subcommand.startsWith("load ")) {
						loadModel();
						setLines((prev) => [
							...prev,
							{
								type: "system",
								content:
									`Loading ${MODEL_DISPLAY_NAME}... (progress shown above)`,
								color: "#06b6d4",
							},
						]);
					} else if (subcommand === "stop") {
						abortGeneration();
						setLines((prev) => [
							...prev,
							{
								type: "system",
								content: "Generation stopped.",
								color: "#f59e0b",
							},
						]);
					} else if (subcommand === "new") {
						aiSessionHistory.current = [];
						setLines((prev) => [
							...prev,
							{
								type: "system",
								content:
									"New session started. Conversation memory cleared.",
								color: "#059669",
							},
						]);
					} else {
						const query = subcommand.startsWith("chat ")
							? cmd.slice(8).trim()
							: subcommand.startsWith("search ")
								? cmd.slice(10).trim()
								: cmd.slice(3).trim();

						if (!isModelLoaded) {
							setLines((prev) => [
								...prev,
								{
									type: "error",
									content:
										"No model loaded. Please load a model first using 'ai load' or 'ai'.",
								},
							]);
							return;
						}
						if (isGenerating) return;
						runAiQuery(query, `Searching your site content for: "${query}"...`);
					}
				} else if (trimmedCmd === "theme") {
					// List available themes with the active one marked
					const themeLines: TerminalLine[] = [
						{ type: "output", content: "Available terminal themes:" },
						{ type: "output", content: "" },
					];
					for (const [name, { label, description }] of Object.entries(
						TERMINAL_THEMES,
					)) {
						const marker = name === terminalTheme ? "●" : " ";
						themeLines.push({
							type: "output",
							content: `  ${marker} ${name.padEnd(11)} ${label} — ${description}`,
						});
					}
					themeLines.push({ type: "output", content: "" });
					themeLines.push({
						type: "output",
						content: `Usage: theme <name>  (current: ${terminalTheme})`,
					});
					setLines((prev) => [...prev, ...themeLines]);
				} else if (trimmedCmd.startsWith("theme ")) {
					const name = trimmedCmd.slice(6).trim().toLowerCase();
					if (TERMINAL_THEMES[name]) {
						applyTerminalTheme(name);
						setLines((prev) => [
							...prev,
							{
								type: "system",
								content: `Terminal theme set to ${TERMINAL_THEMES[name].label}.`,
								color: "#06b6d4",
							},
						]);
					} else {
						setLines((prev) => [
							...prev,
							{
								type: "error",
								content: `Unknown theme: ${name || "(empty)"}.`,
							},
							{
								type: "output",
								content: `Available: ${Object.keys(TERMINAL_THEMES).join(", ")}`,
							},
						]);
					}
				} else if (COMMANDS[trimmedCmd]) {
					const result = COMMANDS[trimmedCmd].action();
					if (result) {
						setLines((prev) => [
							...prev,
							{ type: "output", content: result },
						]);
					}
				} else {
					setLines((prev) => [
						...prev,
						{
							type: "error",
							content: `Command not found: ${trimmedCmd}`,
						},
						{
							type: "error",
							content: 'Type "help" for available commands.',
						},
					]);
				}
			},
			[
				isAiMode,
				isGenerating,
				isModelLoaded,
				isSupported,
				isLoading,
				searchResults,
				currentPath,
				terminalTheme,
				onClose,
				loadModel,
				unloadModel,
				applyTerminalTheme,
				aiSessionHistory,
				setLines,
				setIsAiMode,
				setSearchResults,
				setCurrentPath,
				setHistory,
				setHistoryIndex,
				router,
				abortGeneration,
				runAiQuery,
			],
		),
	};
}
