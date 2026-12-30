# 004 · Recursive Text Splitter: Solution and analysis

## Why interviewers ask this

- **It's the default chunker in LangChain and LlamaIndex**, so most RAG systems you'll join already use it. Interviewers want to know whether you understand what it does and where it fails, rather than treating it as a black box.
- **It tests recursion and greedy packing together**, with real edge cases: empty pieces, separators that don't exist in the text, overlap bigger than a piece, and pieces that never fit.
- **L3 is a real production problem.** Developer documentation, runbooks and reports are full of code and tables. A code sample cut in half or a table row separated from its header gives the model wrong or useless context.

**What they expect from a 2-year AI engineer:** implement the split-then-merge algorithm without infinite loops, explain why the separator order is "paragraph → line → word → character", and know when a size limit should be broken on purpose (atomic blocks) and how to flag it.

## The key idea

Split **coarse first**, and only go finer for pieces that are still too big. Then **merge** the small pieces back up to the chunk size, so you don't end up with thousands of one-word chunks.

```
text (60 chars), chunkSize 20
│ split on "\n\n"
├── "Para one is here."            17 ≤ 20 → good
├── "Para two is longer than ..."  36 > 20 → recurse with ["\n", " ", ""]
│     split on " " → Para, two, is, longer, than, twenty, chars.
│     merge with " " → "Para two is longer" | "than twenty chars."
└── "Three"                         5 ≤ 20 → good
result: ["Para one is here.", "Para two is longer", "than twenty chars.", "Three"]
```

The separator order is a ranking of "how natural is this boundary". A paragraph break is the best place to cut, then a line, then a space, and cutting inside a word is the last resort.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | recursive split | First matching separator; recurse only on pieces that are too big, with the finer separators. |
| L2 | merge with overlap | Greedy packing; overlap is a sliding window of whole pieces; flush before handling a big piece to keep order. |
| L3 | atomic blocks + metadata | Segment by line into prose, code and table first; never split atomic blocks; flag them as `oversized`. |

**Overlap is in whole pieces.** In `'one two three four five six'` with size 10 and overlap 4, `three` (5 characters) can't be overlap, so `'four five'` starts fresh. The splitter never cuts a piece to make overlap fit. That's the right call: half a word is worse than no overlap.

**Why flag `oversized` instead of splitting the code anyway?** Splitting a function in half makes both halves useless for retrieval and answers. Most embedding models accept several thousand tokens, so a larger chunk is usually fine. The flag lets the caller decide: embed as is, summarise it, or split it with a language-aware splitter (by function or class).

**Why segment before splitting?** If you only add ```` ``` ```` as a separator, the splitter still merges a code block with surrounding prose or cuts it when it's big. Segmenting first gives code and tables hard boundaries.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core:

```ts
private split(text: string, seps: string[]): string[] {
  const picked = pickSeparator(text, seps) ?? { sep: '', rest: [] };
  const out: string[] = [];
  let good: string[] = [];
  const flush = () => {
    if (good.length) out.push(...mergeSplits(good, picked.sep, this.chunkSize, this.chunkOverlap));
    good = [];
  };
  for (const piece of splitOn(text, picked.sep)) {
    if (piece.length <= this.chunkSize) { good.push(piece); continue; }
    flush();
    if (picked.rest.length === 0) out.push(piece);
    else out.push(...this.split(piece, picked.rest));
  }
  flush();
  return out;
}
```

And the merge loop:

```ts
for (const d of splits) {
  const extra = () => d.length + (current.length > 0 ? sepLen : 0);
  if (total + extra() > chunkSize && current.length > 0) {
    emit();
    while (total > chunkOverlap || (total + extra() > chunkSize && total > 0)) {
      total -= current[0]!.length + (current.length > 1 ? sepLen : 0);
      current.shift();
    }
  }
  current.push(d);
  total += d.length + (current.length > 1 ? sepLen : 0);
}
```

## Complexity

- **L1/L2 split:** each character is visited once per recursion level, and there are at most `separators.length` levels, so O(n × s), which is O(n) for a fixed list.
- **Merge:** each piece is pushed and shifted at most once. `Array.shift` is O(length), but `current` only holds about one chunk's worth of pieces, so it is effectively O(pieces). A deque or a start index makes it strictly linear.
- **L3:** one pass over the lines, plus the splitter on prose. O(n) overall. Space is O(n) for the output.

## Common mistakes

1. Recursing with the **full** separator list instead of the remaining ones, which loops forever on a piece that contains the separator but is still too big.
2. Forgetting to flush the "good" pieces before handling a big piece, which puts chunks out of order.
3. Counting the separator for the first piece in a chunk, which makes every chunk one separator shorter than allowed.
4. An overlap loop that can never empty `current`, for example removing pieces only while `total > chunkOverlap` when the next piece still doesn't fit.
5. Treating ```` ``` ```` as just another separator. The code block still gets merged with prose or cut when it's large.
6. Silently dropping an unclosed code fence or a trailing table, so content disappears from the index.
7. Not trimming chunks, which leaves chunks of pure whitespace that waste embedding calls and match random queries.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| text that fits / empty | The base cases of the recursion. |
| paragraph → line → word | Coarse separators first, finer ones only where needed. |
| empty separator / hard cut | The last-resort paths. |
| bad maxSize | Input validation. |
| mergeSplits with and without overlap | The exact greedy packing rules. |
| overlap only keeps whole pieces | The overlap window drops pieces that don't fit. |
| paragraphs kept whole | The splitter only cuts the big paragraph. |
| trims and drops empty | No whitespace-only chunks. |
| never longer than chunkSize | The invariant, checked on repeated real text. |
| validates options | `chunkOverlap >= chunkSize` is rejected. |
| segmentBlocks | Code, table and prose detected in order. |
| atomic blocks + oversized | Code and tables survive whole, and the flag is set. |
| metadata | Caller metadata copied, and index counts across the document. |
| unclosed fence | The edge case runs to the end instead of being lost. |
| prose still split | Segmentation and recursion work together. |

## How to test

```bash
cd practice/ai
npm test -- 004
npx vitest 004                  # watch mode
npx vitest run 004 -t "L2"      # one level
npm run test:solution -- 004
```

## Follow-up questions to expect

- **"Characters or tokens?"** Production splitters measure length with the embedding model's tokenizer. Make the length function injectable, as in question 003, and the algorithm stays the same.
- **"How would you split source code?"** Use language-aware separators (class, function, blank line), or better, a parser such as tree-sitter to cut at function and class boundaries, and attach the file path and symbol name as metadata.
- **"A table has 2,000 rows. Now what?"** Split it by rows and **repeat the header row** in every chunk, so each chunk can be understood alone. Or convert rows into sentences ("Region: North, Revenue: 10M") before embedding.
- **"How do you know your splitter is any good?"** Build a retrieval eval: questions with known source passages, then measure recall@k and answer quality for different splitters and sizes. Also inspect the smallest and largest chunks by hand, because that's where bugs hide.
- **"What is semantic chunking?"** Embed each sentence and cut where the similarity between neighbouring sentences drops. It follows topic changes better, but it costs an embedding call per sentence at ingestion time and is harder to debug. Start with recursive splitting and move to semantic chunking only if evals show a gain.
