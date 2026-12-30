# 003 · Fixed-Size Chunker with Overlap

**Topic:** RAG ingestion, chunking · **Why it matters:** retrieval can only return what you chunked. Chunk size, overlap and stable ids decide whether answers have the right context and whether citations point to the right place.

Split documents into overlapping chunks: first by characters, then by tokens without cutting words, and finally with stable ids and offsets for citations. Write your code in `src/index.ts`.

```bash
npm test -- 003
npm run test:solution -- 003
```

---

## L1 · Chunk by characters with overlap

```ts
chunkByChars('abcdefghij', 4, 2); // ['abcd', 'cdef', 'efgh', 'ghij']
chunkByChars('abcde', 4, 0);      // ['abcd', 'e']
```

- `chunkByChars(text, size, overlap): string[]`.
- Work on **code points** (`Array.from(text)`), so an emoji is never cut in half.
- Chunks start at `0, step, 2·step, ...` where `step = size - overlap`, and each is up to `size` long.
- Stop as soon as a chunk reaches the end of the text. Never emit a final chunk made only of overlap (`'abcdef', 4, 2` gives two chunks, not three).
- Empty text gives `[]`.
- `size` must be an integer ≥ 1, and `overlap` an integer with `0 ≤ overlap < size`. Otherwise throw a `RangeError`.

## L2 · Chunk by tokens without splitting words

```ts
type TokenChunkOptions = { maxTokens: number; overlapTokens: number; countTokens: (text: string) => number };
chunkByTokens('a b c d e f g h', { maxTokens: 3, overlapTokens: 1, countTokens: wordCount });
// ['a b c', 'c d e', 'e f g', 'g h']
```

- A **word** is a run of non-whitespace characters (`/\S+/g`). A chunk is the **original text** from the start of its first word to the end of its last word, so whitespace inside a chunk is kept exactly.
- **Grow** a chunk one word at a time while `countTokens(chunkText) <= maxTokens`. A single word that is already too big becomes a chunk on its own.
- **Overlap:** if a chunk covers words `i..j`, the next chunk starts at the **earliest** word `k` with `i < k ≤ j + 1` such that the text of words `k..j` has `countTokens ≤ overlapTokens`. (`k = j + 1` means no overlap.) Because `k > i`, the chunker always moves forward.
- Stop after the chunk that contains the last word. Whitespace-only text gives `[]`.
- `chunkSpans(text, opts): { text, start, end }[]` returns the same chunks with UTF-16 offsets, where `text.slice(start, end) === chunk.text`. `chunkByTokens` returns just the texts.
- `maxTokens` must be an integer ≥ 1, and `overlapTokens` an integer in `[0, maxTokens)`. Otherwise `RangeError`.

## L3 · Stable ids and offsets for citations

```ts
type Chunk = { id: string; docId: string; index: number; text: string; start: number; end: number; tokenCount: number };
```

- `chunkId(docId, text, occurrence)`: the first **16 hex characters** of SHA-256 of `` `${docId}\u0000${occurrence}\u0000${text}` `` (use `node:crypto`).
- `chunkDocument(docId, text, opts): Chunk[]` uses the L2 chunks. `index` is the position (0, 1, 2...). `occurrence` is how many earlier chunks in this document had the **same text** (0 for the first). `tokenCount` is `countTokens(chunk.text)`.
- Ids must be the same on every run, different for different documents, unique within a document, and **unchanged for earlier chunks when text is appended** to the document.
- `chunksForRange(chunks, start, end)`: ids of the chunks that overlap the half-open range `[start, end)`, in document order. Throw a `RangeError` if `end < start`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
