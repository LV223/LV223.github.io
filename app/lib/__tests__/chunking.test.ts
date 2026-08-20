import { chunkContent } from "@/lib/chunking";

const METADATA = { title: "Test", date: "2026-01-01", category: "blog" };

describe("chunkContent", () => {
	it("splits a post into sections by headings", () => {
		const body = `
Some intro paragraph here.

## Section One

This is the first section content.

### Subsection A

Detailed sub section content.

## Section Two

Second section content.
`;

		const chunks = chunkContent(body, "test-post", "Test Post", "/context/test-post", "post", METADATA);

		expect(chunks.length).toBe(4);
		expect(chunks[0].heading).toBe("Summary");
		expect(chunks[0].text).toContain("intro paragraph");
		expect(chunks[1].heading).toBe("Section One");
		expect(chunks[1].text).toContain("first section content");
		expect(chunks[2].heading).toBe("Subsection A");
		expect(chunks[2].text).toContain("sub section content");
		expect(chunks[3].heading).toBe("Section Two");
		expect(chunks[3].text).toContain("Second section content");
	});

	it("strips frontmatter before chunking", () => {
		const body = `---
title: Test Post
date: 2026-01-01
---
Some actual content here.

## Details

More content appears here and it is now long enough to pass the minimum length threshold.`;

		const chunks = chunkContent(body, "test", "Test", "/test", "post", METADATA);
		expect(chunks.length).toBe(2);
		expect(chunks[0].text).toContain("actual content");
		expect(chunks[1].text).toContain("More content appears here");
	});

	it("strips markdown image syntax, keeping alt text", () => {
		const body = "![Photo of a cat](/images/cat.png)\n\nSome text about the photo.";
		const chunks = chunkContent(body, "test", "Test", "/test", "post", METADATA);
		expect(chunks.length).toBe(1);
		expect(chunks[0].text).toContain("Photo of a cat");
		expect(chunks[0].text).toContain("text about the photo");
	});

	it("strips markdown link syntax, keeping display text", () => {
		const body = "See [my project](https://example.com) for details.";
		const chunks = chunkContent(body, "test", "Test", "/test", "post", METADATA);
		expect(chunks.length).toBe(1);
		expect(chunks[0].text).toContain("my project");
		expect(chunks[0].text).not.toContain("[my project]");
	});

	it("strips bold and italic markers", () => {
		const body = "This is **very important** and *emphasized*.";
		const chunks = chunkContent(body, "test", "Test", "/test", "post", METADATA);
		expect(chunks.length).toBe(1);
		expect(chunks[0].text).toContain("very important");
		expect(chunks[0].text).toContain("emphasized");
		expect(chunks[0].text).not.toContain("**");
	});

	it("strips blockquote markers", () => {
		const body = "> A famous quote\n> By someone";
		const chunks = chunkContent(body, "test", "Test", "/test", "post", METADATA);
		expect(chunks.length).toBe(1);
		expect(chunks[0].text).toContain("A famous quote");
		expect(chunks[0].text).not.toContain(">");
	});

	it("strips inline code backticks and their contents", () => {
		const body = "Run \`npm run build\` to compile the project and start the development server.";
		const chunks = chunkContent(body, "test", "Test", "/test", "post", METADATA);
		expect(chunks.length).toBe(1);
		expect(chunks[0].text).toContain("compile the project");
		expect(chunks[0].text).not.toContain("`");
	});

	it("strips code blocks", () => {
		const body = "Some text.\n\n\`\`\`js\nconst x = 1;\n\`\`\`\n\nMore text.";
		const chunks = chunkContent(body, "test", "Test", "/test", "post", METADATA);
		expect(chunks.length).toBe(1);
		expect(chunks[0].text).toContain("Some text");
		expect(chunks[0].text).toContain("More text");
	});

	it("removes horizontal rules", () => {
		const body = "Text above.\n\n---\n\nText below.";
		const chunks = chunkContent(body, "test", "Test", "/test", "post", METADATA);
		expect(chunks.length).toBe(1);
		expect(chunks[0].text).toContain("Text above");
		expect(chunks[0].text).toContain("Text below");
	});

	it("assigns correct metadata to every chunk", () => {
		const body = "Intro.\n\n## Section\n\nContent.";
		const chunks = chunkContent(body, "sluggy", "Source Title", "/context/sluggy", "post", METADATA);
		for (const chunk of chunks) {
			expect(chunk.source).toBe("Source Title");
			expect(chunk.slug).toBe("sluggy");
			expect(chunk.url).toBe("/context/sluggy");
			expect(chunk.type).toBe("post");
			expect(chunk.metadata.title).toBe("Test");
		}
	});

	it("generates unique chunk IDs", () => {
		const body = "Intro\n\n## First\n\nContent one.\n\n## Second\n\nContent two.";
		const chunks = chunkContent(body, "test", "Test", "/test", "post", METADATA);
		const ids = chunks.map((c) => c.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it("returns empty array for empty body", () => {
		const chunks = chunkContent("", "empty", "Empty", "/empty", "post", METADATA);
		expect(chunks).toEqual([]);
	});

	it("returns empty array for whitespace-only body", () => {
		const chunks = chunkContent("   \n\n   ", "ws", "WS", "/ws", "post", METADATA);
		expect(chunks).toEqual([]);
	});

	it("returns a single chunk when there are no headings", () => {
		const body = "Just a single paragraph of text that is long enough to become a chunk. It needs to be more than twenty characters.";
		const chunks = chunkContent(body, "no-headings", "No Headings", "/no-headings", "post", METADATA);
		expect(chunks.length).toBe(1);
		expect(chunks[0].heading).toBe("Summary");
	});

	it("skips sections with text shorter than 20 characters", () => {
		const body = "## Short\n\nHi\n\n## Long\n\nThis section has enough text to pass the minimum length threshold.";
		const chunks = chunkContent(body, "short", "Short", "/short", "post", METADATA);
		expect(chunks.length).toBe(1);
		expect(chunks[0].heading).toBe("Long");
	});

	it("handles --- separator lines without treating them as horizontal rules in chunking", () => {
		const body = "Intro text\n\n---\n\nMore text after hr.";
		const chunks = chunkContent(body, "hr-test", "HR Test", "/hr-test", "post", METADATA);
		expect(chunks.length).toBe(1);
		expect(chunks[0].text).toContain("Intro text");
		expect(chunks[0].text).toContain("More text after hr");
	});

	it("preserves newlines within chunks", () => {
		const body = "Line one.\n\nLine two.\n\nLine three.";
		const chunks = chunkContent(body, "newlines", "Newlines", "/newlines", "post", METADATA);
		expect(chunks.length).toBe(1);
		expect(chunks[0].text).toContain("Line one");
		expect(chunks[0].text).toContain("Line two");
	});
});
