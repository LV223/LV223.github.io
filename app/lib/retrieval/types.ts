import type { SearchItem } from "@/lib/searchIndex";
import type { ScoredChunk } from "@/lib/embeddingIndex";

export type CandidateSource = "semantic" | "keyword" | "default";

export interface RetrievalCandidate {
	id: string;
	docKey: string;
	isWholePost: boolean;
	title: string;
	url: string;
	section: string;
	content: string;
	type: string;
	priority: number;
	sourceKind: CandidateSource;
	semanticScore: number;
	keywordScore: number;
	finalScore?: number;
}

export interface RetrievalResult {
	context: string;
	sources: string[];
	candidates: RetrievalCandidate[];
}

export interface KeywordHit {
	item: SearchItem;
	score: number;
}

export interface AssembleInput {
	query: string;
	semanticChunks: ScoredChunk[];
	keywordHits: KeywordHit[];
	defaultItems: SearchItem[];
	isNavigation: boolean;
	isTrivial: boolean;
}
