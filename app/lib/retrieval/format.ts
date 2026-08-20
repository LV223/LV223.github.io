import type { RetrievalCandidate } from "./types";

function typeLabel(type: string): string {
	switch (type) {
		case "post":
			return "Context Post";
		case "paper":
			return "Paper";
		case "app":
		case "project":
			return "App / Project";
		case "page":
			return "Page";
		case "external":
			return "External Link";
		default:
			return "Page";
	}
}

export function formatContextItem(
	candidate: RetrievalCandidate,
	idx: number,
): string {
	const label = typeLabel(candidate.type);
	const sectionLine =
		candidate.section && candidate.section !== candidate.title
			? `\nSection: ${candidate.section}`
			: "";
	return `[Document ${idx + 1} — ${label}]
Title: ${candidate.title}
URL: ${candidate.url}${sectionLine}
Content:
${candidate.content}`;
}
