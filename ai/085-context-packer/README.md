# 085 · Context Packer

**Topic:** RAG context assembly · **Why it matters:** retrieval gives you more chunks than fit in the prompt. Which chunks you keep, in what order, and how you label them for citations decides answer quality more often than the model does.

Write the step between the retriever and the prompt: choose chunks by score within a token budget, remove duplicates, order them, and build a numbered context with a citation map. The token counter is injected. Write your code in `src/index.ts`.

```bash
npm test -- 085
npm run test:solution -- 085
```

---

## L1 · Pack retrieved chunks into a budget by score

```ts
const p = pack(chunks, 1000, { countTokens });
// { chunks: [...best first], usedTokens: 940, dropped: ['id-of-chunk-that-did-not-fit'] }
```

- `Chunk = { id, source, text, score, start, end }`. `start`/`end` are character offsets in the source document, `end` exclusive.
- `pack(chunks, budget, opts)`:
  - `budget` must be a non-negative integer, otherwise throw a `RangeError`. Two chunks with the same `id` throw an `Error` whose message contains `"duplicate"`.
  - Rank by `score` descending. Equal scores: `id` ascending.
  - Walk the ranking. A chunk's cost is `countTokens(text)`. If `usedTokens + cost <= budget`, take it. Otherwise add its id to `dropped` and **keep going**: a later, smaller chunk may still fit.
  - Call `countTokens` at most once per chunk.
  - Return the taken chunks in ranking order, the total cost, and the dropped ids in the order they were considered.

## L2 · Dedupe overlapping chunks and order by source

- `dedupe: true`: while walking the ranking, a chunk is a **duplicate** if either
  - it comes from the same `source` as an already-taken chunk and their ranges overlap (`a.start < b.end && b.start < a.end`, so touching ranges don't overlap), or
  - its text equals an already-taken chunk's text after trimming, collapsing whitespace and lowercasing.
  
  Duplicates go to `dropped` and use no budget.
- `order: 'source'`: group the taken chunks by source. Groups appear in the order of their best-ranked chunk. Inside a group, sort by `start` ascending. This puts neighbouring text from one document next to each other.
- `order: 'score'` (the default) keeps ranking order.

## L3 · Lost-in-the-middle ordering and a citations map

- `order: 'edges'`: models pay most attention to the start and the end of a long context. Put the taken chunks (in ranking order `r1, r2, r3, ...`) at the edges, with the weakest in the middle: `r1, r3, r5, ..., r4, r2`. For example 5 chunks → `[r1, r3, r5, r4, r2]`.
- `overheadPerChunk` (default `0`) is added to every chunk's cost, for the `[n] ` label and separators.
- `buildContext(chunks, budget, opts)` packs with the same options, then numbers the chunks **in their final order** from 1. It returns:
  - `text`: blocks `"[n] <chunk text>"` joined with `"\n\n"` (empty string when nothing fits),
  - `citations`: `{ n: { id, source, start, end } }`,
  - `usedTokens`.
- `resolveCitations(answer, citations)` finds every `[n]` in the model's answer and returns:
  - `cited`: the citations for known numbers, unique, in order of first mention,
  - `sources`: the unique `source` values of `cited`, in the same order,
  - `unknown`: numbers that are not in the map (unique, in order). These are citations the model made up.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
