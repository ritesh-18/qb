# 064 · Edit distance utilities

**Topic:** string similarity · **Why it matters:** fuzzy matching fixes typos in search queries, maps LLM output like "Bangalore" to a canonical label like "Bengaluru", and scores extraction results against expected answers.

Build Levenshtein distance, Damerau distance and a normalised similarity score, then a fast bounded version for fuzzy matching against a long list. Write your code in `src/index.ts`.

```bash
npm test -- 064
npm run test:solution -- 064
```

---

## L1 · Levenshtein distance

```ts
levenshtein('kitten', 'sitting'); // 3  (k→s, e→i, insert g)
levenshtein('', 'abc');           // 3
levenshtein('hi👋', 'hi');        // 1
```

- `levenshtein(a: string, b: string): number` is the minimum number of single-character insertions, deletions and substitutions that turn `a` into `b`.
- Compare **code points** (`Array.from`), so an emoji is one character.
- Case-sensitive. Symmetric. Use O(min(n, m)) memory: two rows, not the full table.

## L2 · Damerau and normalised similarity

- `damerauLevenshtein(a, b): number` adds one more operation: swapping two **adjacent** characters costs 1 (`'ca' → 'ac'` is 1).
  - Implement the **optimal string alignment** (OSA) variant: a swapped pair can't be edited again. So `damerauLevenshtein('ca', 'abc')` is `3`, not `2`.
- `similarity(a, b, opts?: { damerau?: boolean; caseInsensitive?: boolean }): number` returns `1 - distance / max(lengthA, lengthB)`, with lengths in code points.
  - Two empty strings give `1`.
  - `damerau: true` uses `damerauLevenshtein`, otherwise `levenshtein`.
  - `caseInsensitive: true` lowercases both strings first.

## L3 · Fuzzy match over a list, efficiently

- `boundedLevenshtein(a, b, maxDistance): number | null` returns the distance if it is `<= maxDistance`, otherwise `null`.
  - Must be **banded**: only fill cells within `maxDistance` of the diagonal, return `null` immediately if the lengths differ by more than `maxDistance`, and stop early as soon as every cell in a row is above `maxDistance`.
  - `maxDistance` must be a non-negative integer, or throw a `RangeError`.
- `fuzzyMatch(query, candidates, { maxDistance, limit?, caseInsensitive? }): Array<{ candidate, index, distance }>`
  - Returns every candidate within `maxDistance` (Levenshtein), sorted by distance, then by original index. Duplicates in the list are separate results.
  - `limit` keeps the first `limit` results. `caseInsensitive` compares lowercased strings but returns the original candidate.
  - Throws a `RangeError` for a bad `maxDistance`.
  - Must handle 50,000 candidates with `maxDistance: 1` in well under a second.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
