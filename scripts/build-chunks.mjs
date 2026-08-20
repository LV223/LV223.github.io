import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CONTENT_DIR = path.join(ROOT, "content");
const OUTPUT_DIR = path.join(ROOT, "public");
const OUTPUT_FILE = path.join(OUTPUT_DIR, "chunks.json");
const EMBEDDINGS_FILE = path.join(OUTPUT_DIR, "embeddings.bin");

const FRONT_MATTER_RE = /^---\n([\s\S]*?)---\n([\s\S]*)$/;

function parseFrontmatter(raw) {
	const match = raw.match(FRONT_MATTER_RE);
	if (!match) return { frontmatter: {}, body: raw };

	const fmText = match[1];
	const body = match[2];
	const frontmatter = {};

	for (const line of fmText.split("\n")) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith("#")) continue;
		const colonIdx = trimmed.indexOf(":");
		if (colonIdx === -1) continue;
		const key = trimmed.slice(0, colonIdx).trim();
		let value = trimmed.slice(colonIdx + 1).trim();

		if (value.startsWith('"') && value.endsWith('"')) {
			value = value.slice(1, -1);
		}

		if (value === "true") value = true;
		else if (value === "false") value = false;
		else if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
			value = value.split(" ")[0];
		}

		frontmatter[key] = value;
	}

	return { frontmatter, body };
}

function stripMarkdown(text) {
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

function generateChunkId(slug, index, type, heading) {
	const safe = heading
		? heading
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, "-")
				.replace(/^-|-$/g, "")
				.slice(0, 40)
		: `sec-${index}`;
	return `${type}-${slug}-${safe}`;
}

function chunkDocument(body, slug, source, url, type, metadata) {
	const cleaned = body.replace(/^---+[\s\S]*?---+\n?/m, "").trim();
	if (!cleaned) return [];

	const lines = cleaned.split("\n");
	const sections = [];
	let currentHeading = "Summary";
	let currentText = [];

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

  const chunks = [];
  for (let i = 0; i < sections.length; i++) {
    const section = sections[i];
    let rawText = section.text.join("\n").trim();

    // Carry a small tail of the previous section for continuity.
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

function readDirRecursive(dir, baseDir = "") {
	const entries = fs.readdirSync(dir, { withFileTypes: true });
	const files = [];
	for (const entry of entries) {
		if (entry.name.startsWith(".")) continue;
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			files.push(...readDirRecursive(fullPath, path.join(baseDir, entry.name)));
		} else if (entry.name.endsWith(".mdx") || entry.name.endsWith(".md")) {
			files.push({ path: fullPath, relativeDir: baseDir || "." });
		}
	}
	return files;
}

function getType(relativeDir) {
	if (relativeDir === ".") return { type: "post", urlPrefix: "/context" };
	return { type: relativeDir, urlPrefix: `/${relativeDir}` };
}

async function build() {
	console.log("[chunks] Building content chunks...");

	const contentFiles = readDirRecursive(CONTENT_DIR);
	console.log(`[chunks] Found ${contentFiles.length} content files`);

	const allChunks = [];

	for (const file of contentFiles) {
		const raw = fs.readFileSync(file.path, "utf-8");
		const { frontmatter, body } = parseFrontmatter(raw);
		const fileName = path.basename(file.path).replace(/\.(mdx|md)$/, "");
		const { type, urlPrefix } = getType(file.relativeDir);

		const title = frontmatter.title || fileName;
		const slug = fileName;
		const url = `${urlPrefix}/${slug}`;

		const metadata = {};
		for (const [key, value] of Object.entries(frontmatter)) {
			if (typeof value === "string" || typeof value === "boolean" || typeof value === "number") {
				metadata[key] = String(value);
			}
		}

		const chunks = chunkDocument(body, slug, title, url, type, metadata);
		allChunks.push(...chunks);
	}

	const textEmbs = [];
	const headingEmbs = [];
	try {
		console.log("[chunks] Computing semantic embeddings...");
		const { pipeline } = await import("@xenova/transformers");
		const extractor = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
		for (const chunk of allChunks) {
			const textResult = await extractor(chunk.text.slice(0, 512), {
				pooling: "mean",
				normalize: true,
			});
			textEmbs.push(new Float32Array(textResult.data));

			const headingText = stripMarkdown(chunk.heading).slice(0, 256);
			const headingResult = await extractor(headingText, {
				pooling: "mean",
				normalize: true,
			});
			headingEmbs.push(new Float32Array(headingResult.data));
		}
		console.log(`[chunks] Computed ${textEmbs.length} text + ${headingEmbs.length} heading embeddings`);
	} catch (err) {
		console.warn(`[chunks] Embedding computation failed: ${err.message}`);
		console.warn("[chunks] Continuing without embeddings (keyword search only)");
	}

	if (!fs.existsSync(OUTPUT_DIR)) {
		fs.mkdirSync(OUTPUT_DIR, { recursive: true });
	}

	// Write chunks.json (text/metadata only)
	const index = {
		chunks: allChunks,
		version: 3,
		generatedAt: new Date().toISOString(),
	};
	fs.writeFileSync(OUTPUT_FILE, JSON.stringify(index), "utf-8");
	console.log(`[chunks] Wrote ${allChunks.length} chunks to ${OUTPUT_FILE}`);

	// Write embeddings.bin (raw binary)
	// Format: [Int32 numChunks][Int32 dim][text embs x N x dim][heading embs x N x dim]
	if (textEmbs.length > 0 && headingEmbs.length > 0) {
		const dim = textEmbs[0].length;
		const header = Buffer.alloc(8);
		header.writeInt32LE(textEmbs.length, 0);
		header.writeInt32LE(dim, 4);

		const textBuf = Buffer.concat(textEmbs.map((e) => Buffer.from(e.buffer)));
		const headingBuf = Buffer.concat(headingEmbs.map((e) => Buffer.from(e.buffer)));

		fs.writeFileSync(EMBEDDINGS_FILE, Buffer.concat([header, textBuf, headingBuf]));
		console.log(`[chunks] Wrote embeddings to ${EMBEDDINGS_FILE} (${textEmbs.length}x${dim})`);
	}
}

build().catch((err) => {
	console.error("[chunks] Build failed:", err);
	process.exit(1);
});
