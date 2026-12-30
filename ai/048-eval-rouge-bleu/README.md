# 048 · ROUGE-L and BLEU

**Topic:** overlap metrics for generated text · **Why it matters:** summarisation and translation evals have used ROUGE and BLEU for years, and they still appear in eval dashboards and papers. You need to know exactly what they count, and what they miss, before trusting them.

Implement ROUGE-L from scratch, then BLEU, then corpus-level BLEU and smoothing. Write your code in `src/index.ts`. Everything is pure functions.

```bash
npm test -- 048
npm run test:solution -- 048
```

All metrics work on `tokenize(text)`: lowercase, then every match of `/[\p{L}\p{N}]+/gu` (runs of letters and digits). Punctuation disappears.

---

## L1 · LCS-based ROUGE-L

```ts
rougeL('the cat on mat', 'the cat sat on the mat');
// LCS = 4 → { precision: 4/4, recall: 4/6, f1: 0.8 }
```

- `tokenize(s)` as above; `'  ...  '` gives `[]`.
- `lcsLength(a, b)`: length of the longest common **subsequence** of two token arrays (tokens in the same order, not necessarily adjacent).
- `rougeL(candidate, reference)` returns `{ precision, recall, f1 }` with `precision = LCS / candidateTokens`, `recall = LCS / referenceTokens`, `f1 = 2PR / (P + R)`. If the LCS is 0 (including when either side is empty), all three are `0`.

## L2 · BLEU

- `bleu(candidate, references, opts?)` with `opts.maxN` (default 4). At least one reference is required and `maxN` must be an integer `>= 1`, or throw a `RangeError`.
- For each `n` from 1 to `maxN`:
  - `total_n` = number of n-grams in the candidate, `max(c - n + 1, 0)`;
  - `match_n` = sum over the candidate's distinct n-grams of `min(count in candidate, max count in any single reference)`. This is "clipping".
  - `p_n = match_n / total_n`.
- If the candidate is empty, or any `match_n` or `total_n` is 0, BLEU is `0`.
- `c` = candidate length. `r` = the reference length **closest** to `c`; on a tie, the shorter one.
- Brevity penalty: `BP = 1` if `c > r`, else `exp(1 - r / c)`.
- `BLEU = BP × exp( (1 / maxN) × Σ log p_n )`.

## L3 · Corpus-level vs sentence-level, smoothing

- `opts.smoothing`: `'none'` (default) or `'add1'`. With `'add1'`, for every `n >= 2`, use `(match_n + 1) / (total_n + 1)`. Unigrams are never smoothed, so a candidate with no matching words still scores `0`.
- `corpusBleu(pairs, opts?)` where `pairs: { candidate, references }[]`: add up `match_n`, `total_n`, `c` and `r` (each sentence's closest reference length) over **all** pairs, then apply the same formula **once** to the sums. It is **not** the average of sentence scores. An empty corpus throws a `RangeError`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
