# 003 · Fixed-Size Chunker with Overlap: Solution and analysis

## Why interviewers ask this

- **Chunking is the first decision in every RAG system** (retrieval-augmented generation: find relevant text, then give it to the model). If a key sentence is split across two chunks, neither chunk may be retrieved, and the model never sees it. Overlap is the simple fix.
- **Embedding models have input limits**, measured in tokens, and retrieved chunks have to fit into the prompt next to everything else. So chunk size must be in tokens, not characters.
- **Citations and re-ingestion need stable ids and offsets.** "Source: page 3, lines 10 to 14" needs offsets back into the original document. Re-indexing a changed document without re-embedding everything needs ids that don't change when the content didn't change.

**What they expect from a 2-year AI engineer:** a correct sliding window with no off-by-one errors and no infinite loop, chunking by tokens with an injected tokenizer, respecting word boundaries, and a sensible answer to "how do you pick chunk size and overlap?" (start around a few hundred tokens with 10 to 20% overlap, then tune it on a retrieval eval).

## The key idea

A chunker is a **sliding window**. The step between windows is `size - overlap`:

```
text:   a b c d e f g h        maxTokens = 3, overlapTokens = 1
chunk0: [a b c]
chunk1:     [c d e]
chunk2:         [e f g]
chunk3:             [g h]      ← contains the last word, so stop
```

Two rules keep it correct:

1. **Always move forward.** The next start must be after the previous start, or the loop never ends. When overlap is large and words are big, a naive "step back by overlap" can step back to where you started.
2. **Stop when you reach the end.** Otherwise the last chunk is a copy of the previous chunk's tail.

For L2 the window is measured with an injected `countTokens`, and it only stops at word boundaries. We store **offsets** instead of rebuilding text with `words.join(' ')`, so the chunk is exactly what was in the document.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | char window + overlap | Code points, not UTF-16; `step = size - overlap`; stop at the end. |
| L2 | token window, whole words | Injected counter; slice the original text by word offsets; overlap measured in tokens; guaranteed progress. |
| L3 | ids and offsets | Content hash + occurrence number for ids; `[start, end)` offsets for citations. |

**Why measure the chunk's text, not add up word counts?** Real tokenizers aren't additive. `count("hello world")` is not always `count("hello") + count("world")`, because spaces join onto words. Counting the actual slice is correct for any tokenizer. It is O(n²) in the worst case; the fix is in "Complexity" below.

**Why content-based ids, not `docId + index`?** With `docId:index`, inserting a paragraph at the top renames every chunk after it, so the whole document must be re-embedded. With a content hash, unchanged chunks keep their ids, and an ingestion job can skip them (see question 020). The occurrence number handles a document where the same text appears twice, such as a repeated disclaimer.

The trade-off: if an edit near the start shifts the chunk **boundaries**, later chunks change text and get new ids anyway. Structure-aware chunkers (questions 004 and 005) reduce this, because their boundaries follow paragraphs and headings instead of a fixed size.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core of L2:

```ts
const ws = words(text); // [{ start, end }] for every /\S+/ match
const slice = (i: number, j: number) => text.slice(ws[i]!.start, ws[j]!.end);
let i = 0;
while (i < ws.length) {
  let j = i;
  while (j + 1 < ws.length && countTokens(slice(i, j + 1)) <= maxTokens) j++;
  out.push({ text: slice(i, j), start: ws[i]!.start, end: ws[j]!.end });
  if (j === ws.length - 1) break;
  let k = j + 1; // no overlap yet
  while (k - 1 > i && countTokens(slice(k - 1, j)) <= overlapTokens) k--;
  i = k; // k > i, so we always move forward
}
```

And the id:

```ts
const occurrence = seen.get(s.text) ?? 0;
seen.set(s.text, occurrence + 1);
const id = createHash('sha256').update(`${docId}\u0000${occurrence}\u0000${s.text}`).digest('hex').slice(0, 16);
```

The `\u0000` separator stops collisions like `docId = "a1", text = "b"` vs `docId = "a", text = "1b"`.

## Complexity

- **L1:** O(n) time and space for n code points.
- **L2:** each chunk calls `countTokens` once per word it grows by and once per overlap word, on text up to the chunk size. That's O(words × chunkSize) tokenizer work. Fine for documents; for very large corpora, count tokens per word once and add them up with a small correction, or tokenize the whole document once and cut on token offsets.
- **L3:** one SHA-256 per chunk, O(chunk length). `chunksForRange` is O(chunks); binary search on `start` makes it O(log n) because chunks are sorted.

## Common mistakes

1. An infinite loop when `overlap >= size`, or when the overlap covers the whole previous chunk. Validate inputs and guarantee `next start > current start`.
2. Emitting a last chunk that is only overlap, which duplicates content in the index and wastes embedding calls.
3. Using `text.slice` on UTF-16 indexes for the character chunker, which cuts emoji and some non-Latin characters into invalid halves.
4. Rebuilding chunks with `words.join(' ')`, which loses newlines and makes offsets wrong, so citations highlight the wrong text.
5. Using `docId + index` as the id and then re-embedding everything after a one-line edit.
6. Using `Math.random()` or a timestamp in the id. Ids must be reproducible.
7. Assuming token counts add up across words. Count the real chunk text with the real tokenizer.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| sliding window | The basic step arithmetic. |
| no overlap / short last chunk | Tiling and the ragged end. |
| no pure-overlap tail | The "stop at the end" rule. |
| empty text, emoji | Edge cases and code points. |
| bad size and overlap | Inputs that would loop forever are rejected. |
| packs whole words + overlap | The L2 algorithm with a simple word counter. |
| keeps original whitespace | Offsets, not `join(' ')`. |
| injected char counter | The counter is really used, and words are never cut. |
| oversized word | The one case where a chunk may exceed `maxTokens`. |
| always makes progress | Overlap can't make the start go backwards. |
| offsets point back | `text.slice(start, end) === chunk.text`. |
| ids stable, doc-scoped, unique | The three id properties. |
| appending keeps earlier ids | Why content hashing beats position-based ids. |
| chunksForRange | Mapping a cited span back to chunks, including the gap between chunks. |

## How to test

```bash
cd practice/ai
npm test -- 003
npx vitest 003                  # watch mode
npx vitest run 003 -t "L2"      # one level
npm run test:solution -- 003
```

## Follow-up questions to expect

- **"How do you choose chunk size and overlap?"** Measure. Build a small set of questions with known source passages and compare recall@k for a few sizes (for example 256, 512 and 1024 tokens) and overlaps. Small chunks are precise but lose context; big chunks keep context but dilute the embedding and use more of the prompt.
- **"What's wrong with fixed-size chunking?"** It ignores structure: it can cut a table, a code block or a list in half and mix two sections into one chunk. Recursive and markdown-aware splitters (004 and 005) fix that, and fixed-size is the fallback inside them.
- **"Why not just embed whole documents?"** A single vector for a 50-page document is an average of everything in it, so it matches no specific question well, and the whole document won't fit in the prompt. Some systems do both: retrieve small chunks, then expand to the surrounding section ("small-to-big" or parent-document retrieval).
- **"How do you show a citation to the user?"** Store `docId`, `start`, `end` and, if available, page numbers with each chunk. When the answer cites a chunk, open the source and highlight `[start, end)`. Question 017 checks that the cited text supports the claim.
- **"A document changed. What do you re-embed?"** Re-chunk it, compare the new chunk ids with the stored ones, embed only the new ids, and delete the ids that disappeared. That's the incremental ingestion pattern in question 020.
