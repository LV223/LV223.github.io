# Retrieval Eval

Offline evaluation of the site-context retrieval pipeline that feeds the
in-browser AI chat (`assembleContext` → `buildSiteSystemMessage` in
`WebLLMContext.tsx`).

## Results

Production config (committed record: `scripts/eval-results/retrieval-eval-2026-08-07.json`):

| metric | value | floor (enforced by jest) |
|---|---|---|
| MRR | 0.872 | ≥ 0.85 |
| Precision@1 | 0.767 | ≥ 0.75 |
| Precision@3 | 1.000 | – |
| Precision@5 | 1.000 | – |
| hit rate (gold in candidates) | 1.000 | ≥ 0.95 |

12 gold queries across intents: exact-title (3), paraphrase (8), hybrid (1),
cross-lingual (1). Latest run: `npm run eval:retrieval` (record lands in
`scripts/eval-results/`).

## How it works

`scripts/eval-retrieval.mjs` (run with Bun) mirrors the browser pipeline using
the same artifacts the browser fetches:

1. **Semantic side** — real `public/chunks.json` + `public/embeddings.bin`,
   query embedded with `Xenova/all-MiniLM-L6-v2` (same model as
   `public/embed.worker.js`), scored with the real `computeScores` /
   `diversityFilter` from `app/lib/semanticUtils.ts`.
2. **Keyword side** — the real `keywordSearch` (Fuse over `searchIndex`).
3. **Assembly** — the real `assembleContext` / `rerank` / `fusion` /
   `fitToBudget` from `app/lib/retrieval/`, including the budget truncation.
4. **Scoring** — MRR + precision@k against `scripts/gold-queries.json`. A
   gold entry lists *accepted docKeys* (e.g. `["context/air"]`) matching the
   semantic chunks' per-slug URLs.

## What was tuned (2026-08-07)

- **Fuse threshold 0.4 → 0.55** (`app/lib/retrieval/keyword.ts`): long
  paraphrase queries returned *zero* keyword hits before this. hit rate
  0.77 → 0.87 at the old weights.
- **Rerank weights** (`app/lib/retrieval/reranker.ts`): rrf 0.55→0.45,
  keyword 0.15→0.25 (semantic 0.25, priority 0.05 unchanged). P@1 0.70→0.77,
  MRR 0.81→0.87. Grid: `npm run eval:retrieval:tune`.

## Known limitations (by design, not bugs)

- **Cross-lingual paraphrase fails.** `context/matrix` is Chinese; MiniLM-L6-v2
  (English) can't bridge an English paraphrase to it. Gold includes one CJK
  title-word query as a sanity check.
- Semantic chunks exist for all 14 posts.

## Maintaining the floor

`app/lib/retrieval/__tests__/evalFloor.test.ts` fails CI if the latest
committed record falls below the floor. Regenerate after any retrieval change:

```bash
npm run eval:retrieval        # score production config, write record
npm run eval:retrieval:tune   # grid-search weights/budget, write tune record
```

Commit `scripts/eval-results/*.json` alongside the code change.
