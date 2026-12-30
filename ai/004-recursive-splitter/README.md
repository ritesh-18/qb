# 004 · Recursive Text Splitter

**Topic:** RAG ingestion, structure-aware chunking · **Why it matters:** this is the default splitter in most RAG frameworks. It keeps paragraphs and sentences together when it can, and only cuts smaller when it has to.

Build a recursive character splitter like LangChain's `RecursiveCharacterTextSplitter`, then teach it to keep code blocks and tables whole. Write your code in `src/index.ts`.

```bash
npm test -- 004
npm run test:solution -- 004
```

---

## L1 · Recursive split down to max size

```ts
splitRecursive('Hello world.\n\nThis is a test\nof splitting', 12);
// ['Hello world.', 'This', 'is', 'a', 'test', 'of splitting']
```

- `splitRecursive(text, maxSize, separators = DEFAULT_SEPARATORS): string[]`, where `DEFAULT_SEPARATORS = ['\n\n', '\n', ' ', '']`.
- If the text is empty, return `[]`. If `text.length <= maxSize`, return `[text]`.
- Otherwise pick the **first** separator in the list that occurs in the text (the empty string `''` always matches and means "split into single characters", by code point). Split on it, drop empty pieces and the separator itself, and recurse on each piece with only the separators **after** the chosen one.
- If no separator matches (a custom list without `''`), hard-cut the text into pieces of `maxSize`.
- `maxSize` must be an integer ≥ 1, otherwise `RangeError`.
- L1 never merges pieces back together, so you get many small pieces. That's L2's job.

## L2 · Merge small pieces back up, with overlap

- `mergeSplits(splits, separator, chunkSize, chunkOverlap): string[]` joins pieces with `separator`, greedily:
  - Keep a running list `current` and its joined length `total` (pieces plus separators between them).
  - Before adding a piece, if `total + piece.length + (current is non-empty ? separator.length : 0) > chunkSize` and `current` is non-empty: emit `current.join(separator).trim()` (skip it if empty), then remove pieces from the **front** of `current` while `total > chunkOverlap`, or while the new piece still wouldn't fit and `total > 0`.
  - Then add the piece. At the end, emit what's left.
  - Example: `mergeSplits(['aaa','bbb','ccc','ddd'], ' ', 7, 3)` gives `['aaa bbb', 'bbb ccc', 'ccc ddd']`.
- `new RecursiveSplitter({ chunkSize, chunkOverlap = 0, separators = DEFAULT_SEPARATORS })`. `chunkSize` must be an integer ≥ 1 and `chunkOverlap` an integer in `[0, chunkSize)`, otherwise `RangeError`.
- `splitText(text): string[]`:
  1. Pick the first separator in the list that occurs in the text (as in L1). Split on it, dropping empty pieces.
  2. Walk the pieces in order. Pieces with `length <= chunkSize` go into a "good" list. When you meet a piece that is too big, first merge and emit the good list with `mergeSplits`, then split the big piece recursively with the **remaining** separators (or emit it as is if none remain).
  3. At the end, merge and emit the remaining good list.

## L3 · Keep code blocks and tables whole

```ts
type DocChunk = { text: string; metadata: { index: number; kind: 'text' | 'code' | 'table'; oversized: boolean; ...yours } };
```

- `segmentBlocks(text)` walks the text line by line and returns blocks `{ kind, text }` in order:
  - **code:** from a line whose trimmed start begins with ```` ``` ```` up to and including the next such line. If the fence never closes, the block runs to the end of the text.
  - **table:** a run of consecutive lines whose trimmed start begins with `|`.
  - **text:** everything else, with consecutive prose lines joined by `\n`. Skip prose blocks that are only whitespace.
- `splitDocument(text, { chunkSize, chunkOverlap?, separators?, metadata? }): DocChunk[]`:
  - Prose blocks are split with `RecursiveSplitter`. Code and table blocks become **one chunk each**, whatever their size.
  - Every chunk's metadata is `{ ...metadata, index, kind, oversized }`, where `index` counts chunks across the whole document from 0, and `oversized` is `text.length > chunkSize`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
