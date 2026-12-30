# 085 · Context Packer: Solution and analysis

## Why interviewers ask this

- **It's the step most RAG demos skip and most production RAG systems get wrong.** Retrieval returns twenty chunks. The prompt has room for eight. Three of them are the same paragraph from overlapping windows. The best one ends up in the middle, where the model tends to ignore it. Each of these lowers answer quality without any error being thrown.
- **It tests trade-offs under a budget.** Greedy by score, what to do when a chunk doesn't fit, what counts as a duplicate, and what order to present things in. There's no single right answer, so the interviewer wants to hear your reasoning.
- **Citations are a product requirement.** Users and compliance teams want to click through to the source. You can only do that if you keep a map from the numbers in the prompt back to document positions.

**What they expect from a 2-year AI engineer:** a correct greedy packer with a clear policy on chunks that don't fit (L1), deduplication by position and by text (L2), and knowledge of the "lost in the middle" effect, plus a citation map that also catches made-up citation numbers (L3).

## The key idea

Packing is a small knapsack problem (fit the most value into a fixed size). The exact solution is expensive and not worth it here, because scores are noisy anyway. Greedy by score, **skipping** chunks that don't fit instead of stopping, is the standard choice.

Ordering is a separate decision from selection:

```
selected by score:  r1  r2  r3  r4  r5
edges order:        r1  r3  r5  r4  r2
                    ▲               ▲
             strongest attention at the start and the end of the context
```

This follows the finding by Liu et al. (2023, "Lost in the Middle") that many models use information at the beginning and end of a long context better than information in the middle. Newer models are better at this, so treat it as something to test on your own evaluation set, not a fixed law.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Greedy packing | Rank by score with an id tie-break. Skip what doesn't fit and keep trying. Count tokens once per chunk. |
| L2 | Dedupe and source order | Duplicates are overlapping ranges in the same source or the same normalised text. They're free. Group by source for readability. |
| L3 | Edges order and citations | Alternate placement from both ends. Number chunks after ordering. Detect citation numbers the model invented. |

### Skip, don't stop
When the second-best chunk is huge, stopping at it wastes the rest of the budget. Skipping it lets smaller relevant chunks in. The cost is that a lower-ranked chunk can get in while a better one is left out. If that worries you, you can truncate the big chunk to fit instead. Say that in the interview.

### Why dedupe at pack time
Chunkers often use overlapping windows (for example 512 tokens with 64 overlap), and the same text can appear in several documents (a FAQ copied into a policy page). Sending both wastes budget and makes the model think a fact is "confirmed twice". Dedupe only against **taken** chunks: a chunk that lost to the budget shouldn't block another one.

### Number after ordering
Citation numbers must match what the model sees. If you number in score order and then reorder, `[2]` in the answer points to the wrong source. That's a quiet, embarrassing bug.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core:

```ts
for (const c of ranked) {
  if (opts.dedupe && (seenText.has(norm(c.text)) || selected.some((s) => overlaps(s, c)))) {
    dropped.push(c.id);
    continue;
  }
  const cost = opts.countTokens(c.text) + overhead;
  if (used + cost > budget) { dropped.push(c.id); continue; }
  used += cost;
  selected.push(c);
  seenText.add(norm(c.text));
}

function edgesOrder<T>(ranked: T[]): T[] {
  const left: T[] = [], right: T[] = [];
  ranked.forEach((x, i) => (i % 2 === 0 ? left.push(x) : right.unshift(x)));
  return [...left, ...right];
}
```

## Complexity

With `n` chunks and `k` taken:

- Ranking: O(n log n).
- Packing: O(n) token counts. The overlap check is O(k) per chunk, so O(n × k) in total. For real sizes (tens of chunks) this is nothing. For thousands, keep an interval list per source sorted by start.
- Ordering: O(k log k) for source order, O(k²) for the `unshift` in edges order, which is fine for small k (use two arrays and reverse once for big k).
- `resolveCitations`: O(length of the answer).

## Common mistakes

1. Stopping at the first chunk that doesn't fit, which leaves budget unused.
2. Counting tokens for the same chunk several times, which is slow with a real tokenizer.
3. Forgetting the per-chunk overhead (labels, separators, source headers), so the prompt overflows by a few hundred tokens.
4. Treating touching ranges (`end === start`) as overlapping and dropping adjacent, useful text.
5. Numbering citations before reordering.
6. Trusting the model's citation numbers. Models sometimes cite `[7]` when there were only five chunks. Check them and handle unknown numbers (drop them, or flag the answer).
7. Not leaving room for the system prompt, the question and the answer when choosing the budget.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| highest scores first, usedTokens | The basic greedy order and accounting. |
| skips a big chunk, keeps trying | Skip, don't stop. |
| exact budget fit, id tie-break | `<=` boundary and determinism. |
| empty input, zero budget | Edge cases. |
| bad budget, duplicate ids | Invalid input fails clearly. |
| counts each chunk once | No repeated tokenizer cost. |
| overlapping range dropped; other source kept | Overlap is per source. |
| touching ranges kept | Exact overlap rule. |
| same text from another source dropped | Text-level dedupe with normalisation. |
| duplicates don't use budget | Dedupe happens before the cost check. |
| source order | Grouping and position sort. |
| edges order, 5 and 2 chunks | The lost-in-the-middle placement. |
| overheadPerChunk | Real prompt overhead is counted. |
| buildContext text and citations | Numbers match the final order. |
| nothing fits | Empty but valid output. |
| resolveCitations | Mapping, dedupe of numbers, made-up citation detection. |

## How to test

```bash
cd practice/ai
npm test -- 085
npx vitest 085                  # watch mode
npx vitest run 085 -t "L2"      # one level
npm run test:solution -- 085
```

## Follow-up questions to expect

- **"Why not just use the biggest context window and send everything?"** Cost and latency grow with input tokens, and quality often drops when relevant text is buried among irrelevant text. A tight, well-ordered context is usually better and cheaper. Prompt caching helps with cost but not with distraction.
- **"How would you handle a chunk that's too big?"** Truncate it to the remaining budget at a sentence boundary, or replace it with a summary. Or fix it upstream with smaller chunks.
- **"How do you add diversity?"** Use MMR (maximal marginal relevance) before packing, so you don't take five chunks that all say the same thing with different wording. Text dedupe only catches exact duplicates.
- **"How would you merge adjacent chunks?"** With source order, neighbouring chunks from one document are next to each other. Merge chunks whose ranges touch into one block with one citation. It reads better and saves label overhead.
- **"How do you know any of this helps?"** Build an evaluation set of questions with known source passages. Measure answer correctness and citation accuracy for score order versus edges order, with and without dedupe, at a few budgets. Keep what wins on your data.
