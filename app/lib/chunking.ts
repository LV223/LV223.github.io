export interface TextChunk {
	id: string;
	text: string;
	source: string;
	slug: string;
	url: string;
	heading: string;
	type: string;
	metadata: Record<string, string>;
}

function stripMarkdown(text: string): string {
	return text
		.replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
		.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
		.replace(/\*\*([^*]+)\*\*/g, "$1")
		.replace(/\*([^*]+)\*/g, "$1")
		.replace(/^>\s*/gm, "")
		.replace(/`{1,3}[^`]*`{1,3}/g, "")
		.replace(/^---+$/gm, "")
		.replace(/#{1,6}\s+/g, "")
		.replace(/\*{1,2}/g, "")
		.trim();
}

function generateChunkId(slug: string, index: number, type: string, heading?: string): string {
	const safe = heading
		? heading.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)
		: `sec-${index}`;
	return `${type}-${slug}-${safe}`;
}

export function chunkContent(
	body: string,
	slug: string,
	source: string,
	url: string,
	type: string,
	metadata: Record<string, string>,
): TextChunk[] {
	const cleaned = body
		.replace(/^---+[\s\S]*?---+\n?/m, "")
		.trim();

	const lines = cleaned.split("\n");
	const sections: { heading: string; text: string[] }[] = [];
	let currentHeading = "Summary";
	let currentText: string[] = [];

	for (const line of lines) {
		const headingMatch = line.match(/^#{2,3}\s+(.+)/);
		if (headingMatch) {
			if (currentText.length > 0) {
				sections.push({ heading: currentHeading, text: currentText });
			}
			currentHeading = headingMatch[1].trim();
			currentText = [];
		} else {
			currentText.push(line);
		}
	}
	if (currentText.length > 0) {
		sections.push({ heading: currentHeading, text: currentText });
	}

	const OVERLAP = 120;

	const chunks: TextChunk[] = [];
	for (let i = 0; i < sections.length; i++) {
		const section = sections[i];
		let rawText = section.text.join("\n").trim();

		// Carry a small tail of the previous section so a section that is
		// split mid-thought still has continuity in its embedding/context.
		if (i > 0) {
			const prevRaw = sections[i - 1].text.join("\n").trim();
			const tail = prevRaw.slice(-OVERLAP);
			if (tail) {
				rawText = `[…]\n${tail}\n\n${rawText}`;
			}
		}

		const breadcrumb =
			section.heading && section.heading !== "Summary"
				? `Source: ${source}\nSection: ${section.heading}\n\n`
				: `Source: ${source}\n\n`;

		const baseText = stripMarkdown(rawText).trim();
		if (baseText.length < 20) continue;

		const text = `${breadcrumb}${baseText}`;

		chunks.push({
			id: generateChunkId(slug, i, type, section.heading),
			text,
			source,
			slug,
			url,
			heading: section.heading,
			type,
			metadata,
		});
	}

	if (chunks.length === 0) {
		const text = stripMarkdown(`Source: ${source}\n\n${cleaned}`).trim();
		if (text.length >= 20) {
			chunks.push({
				id: `${type}-${slug}-body`,
				text,
				source,
				slug,
				url,
				heading: source,
				type,
				metadata,
			});
		}
	}

	return chunks;
}
