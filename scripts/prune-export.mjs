// Post-export cleanup for the static build.
//
// - out/TTF is a byte-for-byte copy of public/TTF that next/font only reads at
//   build time; the exported CSS/HTML reference the re-hosted faces under
//   /_next/static/media instead. Nothing references out/TTF at runtime, so it
//   is pure dead weight in the deploy artifact and the desktop .app.
// - .DS_Store files are macOS junk that rides along with the export.
import { rmSync, readdirSync, lstatSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "out");

if (!existsSync(outDir)) {
	console.log("prune-export: no out/ directory, nothing to do");
	process.exit(0);
}

rmSync(join(outDir, "TTF"), { recursive: true, force: true });

function pruneDsStore(dir) {
	for (const entry of readdirSync(dir)) {
		const full = join(dir, entry);
		const stat = lstatSync(full); // don't follow symlinks (cycle hazard)
		if (stat.isSymbolicLink()) continue;
		if (stat.isDirectory()) {
			pruneDsStore(full);
		} else if (entry === ".DS_Store") {
			rmSync(full, { force: true });
		}
	}
}
pruneDsStore(outDir);

console.log("prune-export: removed out/TTF and .DS_Store files");
