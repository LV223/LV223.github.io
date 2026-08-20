# LV223

Personal site with in-browser AI: WebLLM chat (WebGPU) and semantic search.

---

## To build the desktop app on macOS:

Quick dev run (builds the site, then opens the app window):

bun run desktop:dev

Package a distributable .app + .dmg (into dist/):

bun run desktop:build

The desktop scripts set `NEXT_PUBLIC_DESKTOP=1`, which keeps the Vercel
analytics/speed-insights trackers out of the desktop bundle (their /_vercel/*
endpoints only exist on Vercel).

Faster iteration — if out/ is already fresh (built via desktop:dev / a build
with NEXT_PUBLIC_DESKTOP=1), skip the site rebuild and just repackage:

./node_modules/.bin/electron-builder --mac

Just the .app without the dmg (fastest validation):
./node_modules/.bin/electron-builder --mac --dir

Notes:
First run of an unsigned .app: right-click → Open (or xattr -dr com.apple.quarantine dist/mac-arm64/LV223.app) to bypass Gatekeeper.

It signs automatically with your Apple Development identity (Apple Development: HowLun Lee) but skips notarization — fine for local use; notarization needs a paid Developer ID + notarize config if you want to distribute.
dist/ is gitignored; out/ is rebuilt by the scripts.

---

## Scripts

| Script | Purpose |
|--------|---------|
| `bun run dev` | Next.js dev server |
| `bun run build` | `build:chunks` → `next build` |
| `bun run build:chunks` | Builds content chunks + text embeddings (`chunks.json`, `embeddings.bin`) |
| `bun run eval:retrieval` | Offline retrieval eval against `gold-queries.json` |
| `bun run test` | Jest |

---

# Feature 1: The AI Terminal (in-browser LLM)

A retro CRT terminal (boot sequence, matrix-decode ASCII art, phosphor glow) that doubles as a personal AI assistant. No backend — the model runs entirely in the visitor's browser via WebGPU, and answers come from **website context** (RAG), never the model's own knowledge.

**Opening:** `Cmd+K` palette → "terminal", the dock icon, or the desktop shortcut. Rendered globally in `app/components/ClientLayout.tsx`; `Esc` closes, `↑`/`↓` recall history.

## Where the pieces live

| Piece | File |
|-------|------|
| Terminal UI (boot animation, themes, command execution, AI mode) | `app/components/RetroTerminal.tsx` |
| Model lifecycle, device detection, chat + RAG orchestration | `app/context/WebLLMContext.tsx` |
| WebLLM worker (hosts the engine) | `public/webllm.worker.js` |
| Semantic search hook (runtime text embeddings + ranking) | `app/hooks/useSemanticSearch.ts` + `public/embed.worker.js` |
| Retrieval pipeline (intent, fusion, rerank, budget) | `app/lib/retrieval/*` |
| Precomputed text embeddings (build time) | `scripts/build-chunks.mjs` |

## The model

| | Desktop | Mobile |
|---|---|---|
| Model | `Qwen2.5-0.5B-Instruct-q4f16_1-MLC` (displayed as "Qwen2.5-0.5B-Instruct (in-browser)") | `SmolLM2-360M-Instruct-q4f16_1-MLC` |
| Download | ~350 MB into browser cache | smaller; shares cache |
| Max output tokens | 256 | 160 |
| Context window | default (~945 MB VRAM profile) | 1024 tokens |
| Extra requirement | — | WebGPU `shader-f16` support |

Device detection (`isMobileBrowser` in `WebLLMContext.tsx`) uses the UA string plus `maxTouchPoints` (to catch iPadOS "request desktop site"); WebGPU is probed with `navigator.gpu.requestAdapter()`. On terminal open the model **auto-loads** and, when already loaded, drops straight into AI Interactive Mode; otherwise `ai` / `ai load` starts it manually with a live progress bar in the terminal.

## Commands

| Command | What it does |
|---------|--------------|
| `help` | Lists all commands (incl. `ai help`) |
| `ls` / `dir` | List site sections |
| `cd <section>` | Navigate (home, context) |
| `context` | Jump straight to the context section |
| `pwd` / `back` / `home` | Current path / previous page / homepage |
| `goto <slug>` | Open a context post by slug |
| `search <query>` | Fuzzy search over context posts; ★-rated relevance; type a number (1–8) to open |
| `theme` / `theme <name>` | Lists or applies CRT themes (phosphor, amber, ibm, dracula, mono; persisted to `localStorage`) |
| `clear` / `exit` | Clear output / close |
| `ai` (alias `ai interactive`) | Enter interactive AI mode (loads model if needed) |
| `ai <question>` | One-shot website-aware question |
| `ai load` / `ai unload` / `ai status` | Load, unload (frees WebGPU memory), status |
| `ai help` | AI command reference |
| `ai chat <q>` / `ai search <q>` | Aliases for `ai <question>` |

While generating, tokens stream into the terminal via a `requestAnimationFrame` batcher (~60 fps appends) so mobile Safari isn't crushed by thousands of tiny state updates.

## The RAG pipeline (`chatWithSiteContext`)

Every query is answered **from website context**, never from the model's own knowledge:

```
user query
   │
   ├─ intent routing (app/lib/retrieval/intent.ts)
   │    ├─ small talk / "who is allen lee?"      → [Site Identity] context only, no retrieval
   │    │   (isSmallTalk / isOwnerIdentityQuery)
   │    ├─ navigation-ish (isNavigationQuery)    → site-section defaults, no retrieval
   │    └─ everything else                       → full retrieval
   │
   ├─ hybrid retrieval
   │    ├─ semantic: MiniLM-L6-v2 (384-dim) embeddings of 89 content chunks
   │    │   from chunks.json + embeddings.bin (built by build:chunks),
   │    │   runtime query embedding from embed.worker.js
   │    └─ keyword: Fuse.js fuzzy search over the site index
   │        (weights: title .4, description .25, content .2, tags .15)
   │
   ├─ assembly (app/lib/retrieval/retrieve.ts)
   │    ├─ reciprocal-rank fusion (fusion.ts) of both rankings
   │    ├─ feature rerank — tuned weights (RRF .45, semantic .25, keyword
   │    │   .25, priority .05; see scripts/RETRIEVAL_EVAL.md)
   │    ├─ dedup: whole-post keyword hits dropped when sectioned semantic
   │    │   chunks for the same doc already exist
   │    ├─ budget fit: max 12 docs × 500 chars, 5,000 chars total,
   │    │   truncated at sentence boundaries
   │    │   (kept small — 0.5B models attend poorly to long contexts)
   │    └─ navigation defaults prepended when relevant
   │
   ├─ system prompt: [Site Identity] (bio, context list, apps, contact) +
   │   retrieved documents, with rules:
   │   answer from context first, admit missing info, include exact site
   │   links only (never fabricate URLs), no HTML, ≤ 8–10 sentences
   │
   └─ streaming completion over the WebGPU engine in webllm.worker.js
      (pinned @mlc-ai/web-llm@0.2.84 with a version handshake)

Retrieval is scored offline against `scripts/gold-queries.json`
(`npm run eval:retrieval`, tuned weights via `eval:retrieval:tune`); the
latest committed record must hold P@1 ≥ 0.75 / MRR ≥ 0.85 or CI fails.
```

The terminal shows retrieval live: `🔍 Searching your site content…` becomes `📄 Found 3 sources: Post A, Post B, +1 more` (or "Answering from site identity (no retrieval needed)").

### Caches & limits

- Context cache: LRU of 100 entries (keyed by query) — repeated questions skip retrieval
- Query-embedding cache: LRU of 100 entries
- Session history: capped at the last 20 messages (~10 exchanges); `exit` quits AI mode
- Mobile keeps retrieval out of the embedding worker and injects a compact keyword-only context to protect its 1K-token window

