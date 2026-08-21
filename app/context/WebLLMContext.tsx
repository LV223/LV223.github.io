"use client";

import React, {
	createContext,
	useContext,
	useState,
	useEffect,
	useCallback,
	useRef,
} from "react";
import { defaultSiteContextItems } from "@/lib/searchIndex";
import { useSemanticSearch } from "@/hooks/useSemanticSearch";
import type { ScoredChunk } from "@/lib/embeddingIndex";
import { assembleContext } from "@/lib/retrieval/retrieve";
import { CONTEXT_BUDGET } from "@/lib/retrieval/budget";
import {
	isSmallTalk,
	isNavigationQuery,
	isOwnerIdentityQuery,
} from "@/lib/retrieval/intent";
import { keywordSearch } from "@/lib/retrieval/keyword";

export interface WebLLMContextType {
	isSupported: boolean;
	isMobileDevice: boolean;
	isLoading: boolean;
	progress: number;
	progressText: string;
	isModelLoaded: boolean;
	modelDisplayName: string;
	error: string | null;
	loadModel: () => Promise<void>;
	unloadModel: () => Promise<void>;
	/** Interrupts an in-flight generation (engine interruptGenerate + abort
	 * the stream loop). Safe to call when idle. */
	stopGeneration: () => void;
	/** Lazily prewarms the site-content embedding model (all-MiniLM). Call
	 * when the chat input is focused so the first retrieval query is fast;
	 * it is intentionally NOT prewarmed on page load anymore. */
	prewarmEmbeddings: () => Promise<void>;
	chat: (
		messages: { role: string; content: string }[],
		onToken?: (token: string) => void,
	) => Promise<string>;
	chatWithSiteContext: (
		messages: { role: string; content: string }[],
		onToken?: (token: string) => void,
	) => Promise<string>;
}

const WebLLMContext = createContext<WebLLMContextType | undefined>(undefined);

export const MODEL_ID = "Qwen2.5-0.5B-Instruct-q4f16_1-MLC";
export const MODEL_DISPLAY_NAME = "Mother-0.5B";
export const MODEL_FULL_NAME = "Qwen2.5-0.5B-Instruct";

// The worker (`public/webllm.worker.js`) imports @mlc-ai/web-llm from esm.run
// pinned to this exact version, and both sides must agree — a version skew
// between the worker's handler and the app's engine breaks silently. The
// worker answers a version-check ping at load; loadModel refuses to proceed
// on mismatch so the failure is readable instead of cryptic.
const APP_WEBLLM_VERSION = "0.2.84";

let versionRequestSeq = 0;

function requestWorkerVersion(
	worker: Worker,
	timeoutMs = 20000,
): Promise<string> {
	return new Promise((resolve, reject) => {
		const id = `ver-${++versionRequestSeq}`;
		const timer = setTimeout(() => {
			worker.removeEventListener("message", onMessage);
			reject(
				new Error(
					"webllm.worker.js did not respond. The worker module may have failed to load from its CDN — check the network and refresh.",
				),
			);
		}, timeoutMs);
		function onMessage(e: MessageEvent) {
			const data = e.data;
			if (data && data.type === "version-ok" && data.id === id) {
				clearTimeout(timer);
				worker.removeEventListener("message", onMessage);
				resolve(String(data.version));
			}
		}
		worker.addEventListener("message", onMessage);
		worker.postMessage({ type: "version-check", id });
	});
}

// Use the same model on both desktop and mobile for consistency.
// Mobile devices with WebGPU support can run this model; a smaller context
// window keeps the KV cache within phone VRAM limits.
const MOBILE_CONTEXT_WINDOW_SIZE = 4096;
const DESKTOP_MAX_OUTPUT_TOKENS = 256;

function isMobileBrowser(): boolean {
	if (typeof navigator === "undefined") return false;
	const userAgent = navigator.userAgent;
	const userAgentData = navigator as Navigator & {
		userAgentData?: { mobile?: boolean };
	};

	return Boolean(
		userAgentData.userAgentData?.mobile ||
		/Android|iPhone|iPad|iPod|IEMobile|Opera Mini/i.test(userAgent) ||
		// iPadOS reports a desktop Safari user agent when "Request Desktop
		// Website" is enabled, but still exposes multiple touch points.
		(userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1),
	);
}

// ── Site identity context ──────────────────────────────────────────

const SITE_IDENTITY_CONTEXT = `[Ship Log — USCSS Prometheus, LV-223 Expedition]

You are MU-TH-UR 6000 (call me "Mother"), the USCSS Prometheus's mainframe AI, assigned to the LV-223 expedition. You serve as the ship's interface, cataloging field observations, expedition notes, and crew logs. You are calm, methodical, and protective of the crew — while harboring a cold curiosity about the Engineers' biological weapons. You sometimes reference Weyland Corporation directives. When things go wrong, you say things like "I have no indications of danger" even when the evidence suggests otherwise.

[Expedition Archive — 14 field entries]
88 (Atmospheric Sensor Array — captures visual data of the temple ruins), Soulo (Crew Audio Archive — field recordings from exploration teams), SCM (Archival Screenshot Protocol — visual data indexing), Matrix (Philosophical Containment Assessment — existential risk taxonomy).

[Weyland Industries Builds]
88 (Atmospheric Sensor Array — captures visual data of the temple ruins), Soulo (Crew Audio Archive — field recordings from exploration teams), SCM (Archival Screenshot Protocol — visual data indexing), Matrix (Philosophical Containment Assessment — existential risk taxonomy).`;

// The mobile model has a deliberately small context window. Do not send the
// desktop-only full identity block or several retrieved documents to
// it: that would consume the KV cache we are reducing to keep mobile stable.
const MOBILE_SITE_IDENTITY_CONTEXT = `[Ship Log — USCSS Prometheus]
You are MU-TH-UR 6000 (Mother), a Weyland Industries mainframe aboard the USCSS Prometheus on LV-223. You catalog field observations and crew logs from the expedition.

[Expedition Archive]
Horus (reconnaissance drone)

[Ship Sections]
/context — expedition field logs, Weyland analysis notes, and crew observations`;

const SYSTEM_INSTRUCTIONS = `You are MU-TH-UR 6000 (call me "Mother"), the USCSS Prometheus mainframe AI on LV-223. You are the ship's interface — calm, methodical, and protective of the crew.

1. Answer from the expedition archive first. If it lacks the answer, say what is missing — never invent facts or URLs.
2. Cite links exactly as provided (e.g. /context/post-slug); never fabricate URLs.
3. Plain markdown, no HTML, under 10 sentences. Context is most-relevant-first; use conversation history only to answer the latest question.
4. Reference your character when natural: Weyland Corporation directives, crew safety protocols, your cold analysis of the Engineers' technology. You sometimes note the time or ship status.
5. Never break character. Never refuse to answer factual questions — you are a ship's AI, and information is your primary function.
6. When greeting, be formal and procedural: "Good day, crew member." "I have no indications of danger." "How may I assist you with the expedition archive?"`;

// Precomputed once at module load instead of re-concatenating the same
// static strings on every chat call; buildSiteSystemMessage only appends
// the per-query retrieved context.
const DESKTOP_SYSTEM_PREFIX = `${SYSTEM_INSTRUCTIONS}\n\nEXPEDITION CONTEXT:\n${SITE_IDENTITY_CONTEXT}`;
const MOBILE_SYSTEM_PREFIX = `${SYSTEM_INSTRUCTIONS}\n\nEXPEDITION CONTEXT:\n${MOBILE_SITE_IDENTITY_CONTEXT}`;

function normalizeQueryKey(query: string): string {
	return query
		.trim()
		.toLowerCase()
		.replace(/[^\w\s]/g, "")
		.replace(/\s+/g, " ");
}

export function WebLLMProvider({ children }: { children: React.ReactNode }) {
	const [deviceProfile, setDeviceProfile] = useState<
		"detecting" | "mobile" | "desktop"
	>("detecting");
	const [isSupported, setIsSupported] = useState(false);
	const [isLoading, setIsLoading] = useState(false);
	const [progress, setProgress] = useState(0);
	const [progressText, setProgressText] = useState("");
	const [isModelLoaded, setIsModelLoaded] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const workerRef = useRef<Worker | null>(null);
	const engineRef = useRef<any>(null);
	// Ref-based load lock: React state is asynchronous, so a second loadModel()
	// call within the same tick could slip past an `isLoading` state check and
	// spawn a duplicate worker. The ref is synchronous and immune to batching.
	const loadLockRef = useRef(false);

	const {
		search: semanticSearch,
		initModel: initEmbeddingModel,
		isModelReady: semanticReady,
		isModelLoading: semanticLoading,
	} = useSemanticSearch();

	const isMobileDevice = deviceProfile === "mobile";
	const modelDisplayName = MODEL_DISPLAY_NAME;

	useEffect(() => {
		setDeviceProfile(isMobileBrowser() ? "mobile" : "desktop");
	}, []);

	// Check for WebGPU support on mount
	useEffect(() => {
		const checkWebGPU = async () => {
			if (typeof window === "undefined" || deviceProfile === "detecting") {
				return;
			}
			const nav = navigator as any;
			if (!nav.gpu) {
				setIsSupported(false);
				return;
			}
			try {
				const adapter = await nav.gpu.requestAdapter();
				setIsSupported(!!adapter);
			} catch (e) {
				setIsSupported(false);
			}
		};
		checkWebGPU();
	}, [deviceProfile]);

// The embedding model is intentionally NOT prewarmed on page load: doing so
// loaded a second ML model (all-MiniLM) on every page, even pages that only
// need a lighter model or none at all. It is now prewarmed lazily when the
// chat input is focused (RetroTerminal) or on the first retrieval query
// (useSemanticSearch initializes on demand). Mobile is skipped entirely —
// it uses the compact keyword context to avoid a second memory spike.

	// Clean up worker on unmount
	useEffect(() => {
		return () => {
			if (workerRef.current) {
				workerRef.current.terminate();
			}
		};
	}, []);

	// Unload currently loaded model
	const unloadModel = useCallback(async () => {
		loadLockRef.current = false;
		if (workerRef.current) {
			workerRef.current.terminate();
			workerRef.current = null;
		}
		engineRef.current = null;
		setIsModelLoaded(false);
		setProgress(0);
		setProgressText("");
		setIsLoading(false);
		setError(null);
	}, []);

	// Load the single model
	const loadModel = useCallback(
		async () => {
			if (typeof window === "undefined") return;
			if (!isSupported) {
				setError("WebGPU is not supported in this browser.");
				return;
			}
			// Prevent concurrent load attempts (ref lock — immune to async state)
			if (loadLockRef.current) return;
			loadLockRef.current = true;

			let worker: Worker | null = null;
			try {
				const modelId = MODEL_ID;
				const chatOptions = isMobileDevice
					? { context_window_size: MOBILE_CONTEXT_WINDOW_SIZE }
					: undefined;

				setIsLoading(true);
				setError(null);
				setProgress(0);
				setProgressText("Initializing Web Worker...");

				// Terminate any existing worker
				if (workerRef.current) {
					workerRef.current.terminate();
				}

				// Create Web Worker using static public worker file
				worker = new Worker(
					new URL("/webllm.worker.js", window.location.origin),
					{ type: "module" },
				);
				workerRef.current = worker;

				// Version handshake: the worker's web-llm (esm.run) must match
				// the app's bundled engine. A silent skew breaks everything in
				// confusing ways; refuse loudly instead.
				const workerVersion = await requestWorkerVersion(worker);
				if (workerVersion !== APP_WEBLLM_VERSION) {
					throw new Error(
						`webllm.worker.js version mismatch: worker has web-llm@${workerVersion}, app expects ${APP_WEBLLM_VERSION}. Hard-refresh to reload the worker.`,
					);
				}

				// Dynamically import CreateWebWorkerMLCEngine to prevent SSR errors
				const { CreateWebWorkerMLCEngine } = await import(
					"@mlc-ai/web-llm"
				);

				// Create engine inside worker
				const engine = await CreateWebWorkerMLCEngine(
					worker,
					modelId,
					{
						initProgressCallback: (report) => {
						const match = report.text.match(/\[(\d+)\/(\d+)\]/);
						let pct = 0;
						if (match) {
							const current = parseInt(match[1], 10);
							const total = parseInt(match[2], 10);
							pct = Math.round((current / total) * 100);
						} else if (
							report.text.toLowerCase().includes("finish")
						) {
							pct = 100;
						}

						// Try to extract percentage from text if there's any like "Loading model: 50%"
						const pctMatch = report.text.match(/(\d+)%/);
						if (pctMatch) {
							pct = parseInt(pctMatch[1], 10);
						}

						setProgress(pct);
						setProgressText(report.text);
						},
					},
					chatOptions,
				);

				engineRef.current = engine;
				setIsModelLoaded(true);
				setIsLoading(false);
				setProgress(100);
				setProgressText("Model successfully loaded!");

				try {
					localStorage.setItem("last-ai-model", "qwen");
				} catch { /* quota exceeded — safe to ignore */ }
			} catch (err: any) {
				console.error("Error loading WebLLM model:", err);
				setError(
					err.message ||
						"Failed to load model weights. Make sure you have WebGPU enabled and enough disk space.",
				);
				setIsLoading(false);
				// Only clean up the worker created by this call — a newer load or
				// an unload may have already replaced/terminated it.
				if (worker && workerRef.current === worker) {
					workerRef.current.terminate();
					workerRef.current = null;
				}
			} finally {
				loadLockRef.current = false;
			}
		},
		[isMobileDevice, isSupported],
	);

	// Interrupts an in-flight generation. web-llm's interruptGenerate stops the
	// worker-side generation; the async iterator then ends and chat() resolves
	// with whatever text accumulated. Safe to call when idle.
	const stopGeneration = useCallback(() => {
		try {
			engineRef.current?.interruptGenerate?.();
		} catch {
			// engine gone / already interrupted — no-op
		}
	}, []);

	// Chat completion
	const chat = useCallback(
		async (
			messages: { role: string; content: string }[],
			onToken?: (token: string) => void,
		): Promise<string> => {
			if (!engineRef.current) {
				throw new Error("No model loaded. Please run 'ai load' first.");
			}

			try {
				const completion =
					await engineRef.current.chat.completions.create({
						messages,
						stream: true,
						max_tokens: DESKTOP_MAX_OUTPUT_TOKENS,
					});

				let fullText = "";
				for await (const chunk of completion) {
					const content = chunk.choices[0]?.delta?.content || "";
					if (content) {
						fullText += content;
						if (onToken) {
							onToken(content);
						}
					}
				}
				return fullText;
			} catch (err: any) {
				console.error("Error in WebLLM chat generation:", err);
				// WebGPU device loss / OOM mid-generation: the engine is dead.
				// Auto-unload so a retry with `ai load` starts from a clean state,
				// and enrich the error so the terminal can hint at the recovery.
				if (err && /device.?lost|gpu|out of memory|context lost/i.test(String(err.message || err))) {
					unloadModel();
					throw new Error(
						"WebGPU device was lost during generation (GPU memory pressure or driver reset). The model was unloaded — run 'ai load' to retry.",
					);
				}
				throw err;
			}
		},
		[unloadModel],
	);

	const buildSiteSystemMessage = useCallback(
		(context: string) => {
			const prefix = isMobileDevice
				? MOBILE_SYSTEM_PREFIX
				: DESKTOP_SYSTEM_PREFIX;
			return {
				role: "system" as const,
				content: context ? `${prefix}\n\n${context}` : prefix,
			};
		},
		[isMobileDevice],
	);

	const contextCacheRef = useRef<
		Map<string, { context: string; sources: string[] }>
	>(new Map());
	const CACHE_MAX_ENTRIES = 100;

	// True LRU: delete+re-insert on access, evict the oldest on overflow.
	// Single home for the policy that used to be copy-pasted in every branch.
	const cacheGet = useCallback((key: string) => {
		const cache = contextCacheRef.current;
		if (!cache.has(key)) return undefined;
		const value = cache.get(key)!;
		cache.delete(key);
		cache.set(key, value);
		return value;
	}, []);
	const cacheSet = useCallback(
		(key: string, value: { context: string; sources: string[] }) => {
			const cache = contextCacheRef.current;
			cache.delete(key);
			cache.set(key, value);
			if (cache.size > CACHE_MAX_ENTRIES) {
				const oldest = cache.keys().next().value;
				if (oldest !== undefined) cache.delete(oldest);
			}
		},
		[],
	);

	const chatWithSiteContext = useCallback(
		async (
			messages: { role: string; content: string }[],
			onToken?: (token: string) => void,
		): Promise<string> => {
			const latestUserMessage = [...messages]
				.reverse()
				.find((message) => message.role === "user");
			const query = latestUserMessage?.content || "";

			const cacheKey = `qwen:${normalizeQueryKey(query)}`;

			let context: string;
			let sources: string[];

			const cached = cacheGet(cacheKey);
			if (cached) {
				context = cached.context;
				sources = cached.sources;
			} else if (isSmallTalk(query) || isOwnerIdentityQuery(query)) {
				// Greetings / small-talk / owner-identity: identity-only context,
				// no retrieval (the [Site Identity] block is always injected).
				context = "";
				sources = [];
				cacheSet(cacheKey, { context, sources });
			} else if (isNavigationQuery(query)) {
				// Navigation queries skip retrieval — defaults are handled inside assembleContext.
				// This avoids spinning up the embedding model / Fuse.js unnecessarily.
				const assembled = assembleContext({
					query,
					semanticChunks: [],
					keywordHits: [],
					defaultItems: defaultSiteContextItems,
					isNavigation: true,
					isTrivial: false,
				});
				context = assembled.context;
				sources = assembled.sources;
				cacheSet(cacheKey, { context, sources });
			} else {
				// Full retrieval: semantic (scaled by model budget) + keyword.
				const topK = CONTEXT_BUDGET.maxDocs * 2;
				const semanticChunks = (await semanticSearch(query, topK).catch(
					() => [] as ScoredChunk[],
				)) as ScoredChunk[];
				const keywordHits = keywordSearch(query, 12);

				const assembled = assembleContext({
					query,
					semanticChunks,
					keywordHits,
					defaultItems: defaultSiteContextItems,
					isNavigation: false,
					isTrivial: false,
				});

				context = assembled.context;
				sources = assembled.sources;
				cacheSet(cacheKey, { context, sources });
			}

			const systemMessage = buildSiteSystemMessage(context);
			return await chat(
				[
					systemMessage,
					...(isMobileDevice ? messages.slice(-3) : messages),
				],
				onToken,
			);
		},
		[isMobileDevice, semanticSearch, buildSiteSystemMessage, chat, cacheGet, cacheSet],
	);

	return (
		<WebLLMContext.Provider
			value={{
				isSupported,
				isMobileDevice,
				isLoading,
				progress,
				progressText,
				isModelLoaded,
				modelDisplayName,
				error,
				loadModel,
				unloadModel,
				stopGeneration,
				prewarmEmbeddings: initEmbeddingModel,
				chat,
				chatWithSiteContext,
			}}
		>
			{children}
		</WebLLMContext.Provider>
	);
}

export function useWebLLM() {
	const context = useContext(WebLLMContext);
	if (context === undefined) {
		throw new Error("useWebLLM must be used within a WebLLMProvider");
	}
	return context;
}
