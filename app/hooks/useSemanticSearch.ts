"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import type { TextChunk, ScoredChunk } from "@/lib/embeddingIndex";
import {
	computeScores,
	diversityFilter,
	toScoredChunks,
	DIVERSITY_SIM_THRESHOLD,
} from "@/lib/semanticUtils";

const CHUNKS_URL = "/chunks.json";
const EMBEDDINGS_URL = "/embeddings.bin";
const QUERY_CACHE_MAX = 100;

type WorkerRequest = { type: string; texts?: string[]; id: string };
type WorkerResponse = { type: string; embeddings?: number[][]; error?: string; id: string };

let requestId = 0;

export function useSemanticSearch() {
	const [chunks, setChunks] = useState<TextChunk[]>([]);
	const [isModelReady, setIsModelReady] = useState(false);
	const [isModelLoading, setIsModelLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const chunksRef = useRef<TextChunk[]>([]);
	const workerRef = useRef<Worker | null>(null);
	const chunkEmbeddingsRef = useRef<Float32Array[] | null>(null);
	const headingEmbeddingsRef = useRef<Float32Array[] | null>(null);
	const queryCacheRef = useRef<Map<string, Float32Array>>(new Map());
	const pendingRef = useRef<Map<string, { resolve: (v: any) => void; reject: (e: any) => void }>>(new Map());

	useEffect(() => {
		let cancelled = false;
		Promise.all([
			fetch(CHUNKS_URL).then((r) => r.json()),
			fetch(EMBEDDINGS_URL)
				.then((r) => r.arrayBuffer())
				.catch(() => null),
		])
			.then(([data, embBuf]) => {
				if (cancelled) return;
				const c = data.chunks as TextChunk[];
				setChunks(c);
				chunksRef.current = c;

				if (embBuf) {
					const numChunks = new Int32Array(embBuf, 0, 1)[0];
					const dim = new Int32Array(embBuf, 4, 1)[0];
					const textBase = 8;
					const headingBase = 8 + numChunks * dim * 4;
					chunkEmbeddingsRef.current = Array.from(
						{ length: numChunks },
						(_, i) => new Float32Array(embBuf, textBase + i * dim * 4, dim),
					);
					headingEmbeddingsRef.current = Array.from(
						{ length: numChunks },
						(_, i) => new Float32Array(embBuf, headingBase + i * dim * 4, dim),
					);
				}
			})
			.catch((e) => {
				if (cancelled) return;
				setError(`Failed to load chunks: ${e.message}`);
			});
		return () => { cancelled = true; };
	}, []);

	useEffect(() => {
		return () => {
			if (workerRef.current) {
				workerRef.current.terminate();
			}
		};
	}, []);

	const sendToWorker = useCallback((data: WorkerRequest): Promise<WorkerResponse> => {
		return new Promise((resolve, reject) => {
			if (!workerRef.current) {
				reject(new Error("Worker not initialized"));
				return;
			}
			pendingRef.current.set(data.id, { resolve, reject });
			workerRef.current.postMessage(data);
		});
	}, []);

	const initModel = useCallback(async () => {
		if (workerRef.current) return;

		setIsModelLoading(true);
		setError(null);

		try {
			const worker = new Worker(
				new URL("/embed.worker.js", window.location.origin),
				{ type: "module" },
			);
			workerRef.current = worker;

			worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
				const { type, id, embeddings, error: errMsg } = event.data;
				const pending = pendingRef.current.get(id);
				if (pending) {
					if (type === "result") {
						pending.resolve(event.data);
					} else if (type === "error") {
						pending.reject(new Error(errMsg || "Worker error"));
					}
					pendingRef.current.delete(id);
				}
				if (type === "ready") {
					setIsModelReady(true);
				}
			};

			worker.onerror = (e) => {
				setError(`Worker error: ${e.message}`);
				setIsModelLoading(false);
			};

			const reqId = `load-${++requestId}`;
			const loadPromise = sendToWorker({ type: "load", id: reqId });
			const timeout = setTimeout(() => {
				setError("Embedding model download timed out. Try again later.");
				setIsModelLoading(false);
			}, 60000);

			await loadPromise;
			clearTimeout(timeout);
			setIsModelReady(true);
		} catch (e: any) {
			const msg = e?.message || "Failed to load embedding model";
			setError(msg);
			console.error("[semantic-search] Model load failed:", e);
		} finally {
			setIsModelLoading(false);
		}
	}, [sendToWorker]);

	const search = useCallback(
		async (query: string, topK = 20): Promise<ScoredChunk[]> => {
			if (!query.trim() || chunksRef.current.length === 0) return [];

			const trimmedQuery = query.trim().toLowerCase();
			const cacheKey = trimmedQuery.slice(0, 128);

			let qVec = queryCacheRef.current.get(cacheKey);

			if (!qVec) {
				if (!workerRef.current) {
					await initModel();
					if (!workerRef.current) return [];
				}

				const reqId = `query-${++requestId}`;
				const result = await sendToWorker({
					type: "embed",
					texts: [trimmedQuery.slice(0, 512)],
					id: reqId,
				});

				if (!result.embeddings || !result.embeddings[0]) return [];
				qVec = new Float32Array(result.embeddings[0]);

				queryCacheRef.current.set(cacheKey, qVec);
				if (queryCacheRef.current.size > QUERY_CACHE_MAX) {
					const firstKey = queryCacheRef.current.keys().next().value;
					if (firstKey) queryCacheRef.current.delete(firstKey);
				}
			}

			const chunkEmbs = chunkEmbeddingsRef.current;
			const headingEmbs = headingEmbeddingsRef.current;

			if (!chunkEmbs || chunkEmbs.length === 0) return [];

			const scored = computeScores(qVec, chunksRef.current, chunkEmbs, headingEmbs);
			const filtered = diversityFilter(
				scored,
				chunkEmbs,
				topK,
				DIVERSITY_SIM_THRESHOLD,
				(i) => chunksRef.current[i]?.slug ?? null,
			);

			return toScoredChunks(filtered);
		},
		[initModel, sendToWorker],
	);

	return {
		chunks,
		search,
		initModel,
		isModelReady,
		isModelLoading,
		error,
	};
}
