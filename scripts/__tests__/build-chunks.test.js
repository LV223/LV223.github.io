const fs = require("fs");
const path = require("path");

const CHUNKS_PATH = path.join(__dirname, "..", "..", "public", "chunks.json");
const EMBEDDINGS_PATH = path.join(__dirname, "..", "..", "public", "embeddings.bin");
const CONTENT_DIR = path.join(__dirname, "..", "..", "content");

describe("build-chunks output (chunks.json)", () => {
	let index;

	beforeAll(() => {
		if (!fs.existsSync(CHUNKS_PATH)) {
			throw new Error(
				"chunks.json not found. Run 'bun run build:chunks' first.",
			);
		}
		index = JSON.parse(fs.readFileSync(CHUNKS_PATH, "utf-8"));
	});

	test("has required top-level fields", () => {
		expect(index).toHaveProperty("chunks");
		expect(index).toHaveProperty("version", 3);
		expect(index).toHaveProperty("generatedAt");
		expect(typeof index.generatedAt).toBe("string");
		expect(index).not.toHaveProperty("embeddings");
		expect(index).not.toHaveProperty("headingEmbeddings");
	});

	test("embeddings.bin exists with correct header and dimensions", () => {
		expect(fs.existsSync(EMBEDDINGS_PATH)).toBe(true);
		const buf = fs.readFileSync(EMBEDDINGS_PATH);
		// Header: Int32 numChunks + Int32 dim = 8 bytes
		const numChunks = buf.readInt32LE(0);
		const dim = buf.readInt32LE(4);
		expect(numChunks).toBe(index.chunks.length);
		expect(dim).toBe(384);
		// File size: 8 + 2 * numChunks * dim * 4
		expect(buf.length).toBe(8 + 2 * numChunks * dim * 4);
	});

	test("contains all expected content types", () => {
		const types = new Set(index.chunks.map((c) => c.type));
		expect(types.has("post")).toBe(true);
	});

	test("every chunk has required fields", () => {
		for (const chunk of index.chunks) {
			expect(chunk).toHaveProperty("id");
			expect(chunk).toHaveProperty("text");
			expect(chunk).toHaveProperty("source");
			expect(chunk).toHaveProperty("slug");
			expect(chunk).toHaveProperty("url");
			expect(chunk).toHaveProperty("heading");
			expect(chunk).toHaveProperty("type");
			expect(chunk).toHaveProperty("metadata");

			expect(typeof chunk.id).toBe("string");
			expect(chunk.id.length).toBeGreaterThan(0);
			expect(typeof chunk.text).toBe("string");
			expect(chunk.text.length).toBeGreaterThanOrEqual(20);
			expect(typeof chunk.source).toBe("string");
			expect(typeof chunk.slug).toBe("string");
			expect(typeof chunk.url).toBe("string");
			expect(typeof chunk.heading).toBe("string");
		}
	});

	test("chunk IDs are unique", () => {
		const ids = index.chunks.map((c) => c.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	test("chunk text is cleaned of markdown syntax", () => {
		for (const chunk of index.chunks) {
			expect(chunk.text).not.toMatch(/!\[.*?\]\(.*?\)/);
			expect(chunk.text).not.toMatch(/\*\*/);
			expect(chunk.text).not.toMatch(/^#+\s/m);
		}
	});

	test("post chunks have correct URL format", () => {
		const postChunks = index.chunks.filter((c) => c.type === "post");
		expect(postChunks.length).toBeGreaterThan(0);
		for (const chunk of postChunks) {
			expect(chunk.url).toMatch(/^\/context\/[\w-]+$/);
		}
	});

	test("matches the expected number of source files", () => {
		const countMdx = (dir, baseDir = "") => {
			let count = 0;
			try {
				const entries = fs.readdirSync(dir, { withFileTypes: true });
				for (const e of entries) {
					if (e.name.startsWith(".")) continue;
					const full = path.join(dir, e.name);
					if (e.isDirectory()) {
						count += countMdx(full, path.join(baseDir, e.name));
					} else if (e.name.endsWith(".mdx") || e.name.endsWith(".md")) {
						count++;
					}
				}
			} catch {}
			return count;
		};

		const fileCount = countMdx(CONTENT_DIR);
		// Each file produces at least 1 chunk, so chunks >= files
		expect(index.chunks.length).toBeGreaterThanOrEqual(fileCount);
	});

	test("has at least some chunks with section headings beyond Summary", () => {
		const withSections = index.chunks.filter((c) => c.heading !== "Summary");
		expect(withSections.length).toBeGreaterThan(10);
	});

	test("metadata contains type-specific fields", () => {
		const postChunks = index.chunks.filter((c) => c.type === "post");
		expect(postChunks.length).toBeGreaterThan(0);
		// Not every post frontmatter carries every field, and chunk order is
		// filesystem-dependent, so assert the fields appear across the post
		// set rather than on a single, order-dependent chunk.
		expect(postChunks.some((c) => c.metadata.title)).toBe(true);
		expect(postChunks.some((c) => c.metadata.date)).toBe(true);
		expect(postChunks.some((c) => c.metadata.category)).toBe(true);
	});

	test("post chunks have valid dates in metadata", () => {
		const postChunks = index.chunks.filter((c) => c.type === "post");
		for (const chunk of postChunks.slice(0, 5)) {
			const date = chunk.metadata.date;
			expect(date).toMatch(/^\d{4}-\d{2}-\d{2}/);
		}
	});
});
