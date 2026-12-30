# 064 · Edit distance utilities: Solution and analysis

## Why interviewers ask this

- **It shows up all over LLM products.** The model writes "Bangalore" but your database says "Bengaluru". A user searches "asistant". An extraction eval needs partial credit when the model returns "Acme Pvt Ltd" instead of "Acme Pvt. Ltd.". Edit distance is the simple, explainable tool for all of these. Search engines such as Elasticsearch and Lucene use it for "fuzzy" queries, limited to 1 or 2 edits for exactly the speed reasons in L3.
- **It's the classic dynamic programming problem.** The interviewer checks that you can write the recurrence, cut memory to two rows, and handle Unicode.
- **L3 tests optimisation thinking.** Running full O(n × m) DP against 50,000 strings is wasteful when you only care about distance ≤ 2. Knowing to bound the work is what separates a working answer from a production one.

**What's expected from a 2-year AI engineer:** a correct two-row Levenshtein (L1), Damerau (OSA) with the third row and a sensible similarity score (L2), and a banded, early-exit version with a length filter (L3). You should be able to say when edit distance is the wrong tool (synonyms, word order, meaning).

## The key idea

### The recurrence
`D[i][j]` is the distance between the first `i` characters of `a` and the first `j` of `b`:

```
D[i][j] = min( D[i-1][j-1] + (a[i]==b[j] ? 0 : 1),   substitute or keep
               D[i-1][j]   + 1,                      delete from a
               D[i][j-1]   + 1 )                     insert into a
```

Each row only needs the row above, so keep two rows.

### Damerau adds a diagonal two steps back
If `a[i] == b[j-1]` and `a[i-1] == b[j]`, you can also come from `D[i-2][j-2] + 1`. That needs a third row. This is the OSA variant: it never edits inside a swapped pair, which is why `'ca' → 'abc'` costs 3, not 2.

### The band
If the answer must be ≤ k, any cell with `|i - j| > k` already costs more than k, since you need that many insertions or deletions just to get there. So only compute the diagonal strip:

```
      b0 b1 b2 b3 b4 b5
a0  [  ■  ■  ■  .  .  . ]     k = 2: only ■ cells are computed
a1  [  ■  ■  ■  ■  .  . ]
a2  [  ■  ■  ■  ■  ■  . ]
a3  [  .  ■  ■  ■  ■  ■ ]
```

And if every cell in a row is > k, no path can come back down, so stop.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Levenshtein | Two rows; code points; swap so the row is the shorter string. |
| L2 | Damerau (OSA), similarity | Third row for transpositions; normalise by the longer length; empty/empty = 1. |
| L3 | Bounded and fuzzy match | Length filter, then a band of width k, then an early exit; stable sort by distance then index. |

**Why normalise by the longer length?** It keeps the score in `[0, 1]` and treats "a" vs "ab" (0.5) as less similar than "abcdefghij" vs "abcdefghi" (0.9). Some libraries normalise by the sum of lengths or use Jaro-Winkler for short names. Mention that the choice depends on the data.

**Why sort by index on ties?** Deterministic output. The same query must return results in the same order every time, or UI and tests become flaky.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The banded core:

```ts
function banded(A: string[], B: string[], k: number): number | null {
  if (Math.abs(A.length - B.length) > k) return null;
  // ...empty cases
  const INF = k + 1;
  let prev = new Array<number>(m + 1).fill(INF);
  let cur = new Array<number>(m + 1).fill(INF);
  for (let j = 0; j <= Math.min(m, k); j++) prev[j] = j;
  for (let i = 1; i <= n; i++) {
    cur.fill(INF);
    const lo = Math.max(1, i - k), hi = Math.min(m, i + k);
    let rowMin = INF;
    if (i <= k) rowMin = cur[0] = i;
    for (let j = lo; j <= hi; j++) {
      const cost = A[i - 1] === B[j - 1] ? 0 : 1;
      const v = Math.min(prev[j - 1]! + cost, prev[j]! + 1, cur[j - 1]! + 1, INF);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > k) return null;
    [prev, cur] = [cur, prev];
  }
  return prev[m]! <= k ? prev[m]! : null;
}
```

Capping values at `INF = k + 1` is safe: once a value is above `k`, its exact size doesn't matter.

## Complexity

- `levenshtein`, `damerauLevenshtein`: O(n × m) time, O(min(n, m)) or O(m) space.
- `boundedLevenshtein`: O(n × k) time.
- `fuzzyMatch`: O(N × L × k) in the worst case, where N is the list size and L the typical length. The length filter skips most candidates for free when lengths vary.

## Common mistakes

1. Indexing strings with `s[i]`, which splits emoji and some scripts into UTF-16 halves.
2. Allocating the full `n × m` table for long strings.
3. Treating Damerau as "Levenshtein plus swap anywhere". The swap is for adjacent characters only, and you need to pick OSA or full Damerau on purpose.
4. Forgetting the empty-string cases in `similarity` and dividing by zero.
5. In the banded version, leaving stale values from an earlier row in cells outside the band. Reset them to `INF`.
6. Skipping the length filter, which is the cheapest win of all.
7. Using edit distance for meaning: "car" vs "automobile" is distance 9 but the same thing. Use embeddings or a synonym list for that.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| classic examples, empty strings | The recurrence and base cases. |
| symmetric, case-sensitive | Basic properties hold. |
| emoji as one edit | Code points, not UTF-16 units. |
| swap costs 1 vs 2 | Damerau is implemented. |
| `ca` → `abc` is 3 | It's specifically OSA. |
| similarity values and options | Normalisation, empty rules, damerau and case flags. |
| bounded within and beyond bound | Correct `null` behaviour, including the length shortcut. |
| agrees with levenshtein on 300 random pairs | The band and early exit never change the answer. |
| bad bound | Validation with `RangeError`. |
| fuzzyMatch ordering and limit | Distance, then index; duplicates kept. |
| case-insensitive matching | Returns originals. |
| 50,000 candidates | Banding and filtering make it fast. |

## How to test

```bash
cd practice/ai
npm test -- 064
npx vitest 064                  # watch mode
npx vitest run 064 -t "L2"      # one level
npm run test:solution -- 064
```

## Follow-up questions to expect

- **"How would you fuzzy-search a million names in milliseconds?"** Don't scan. Use a BK-tree, a Levenshtein automaton over a trie (what Lucene does), or a trigram index to pull candidates, then verify with the banded distance.
- **"How would you use this to normalise LLM output to a fixed label set?"** Lowercase and trim, try an exact match, then fuzzy match with a small `maxDistance` relative to length (or a similarity threshold). If nothing is close, return "unknown" instead of guessing, and log it.
- **"Edit distance for evals?"** Fine for short exact fields such as IDs and names, often as character error rate. For sentences, use token-level metrics or an LLM judge, because word order and paraphrase break character distance.
- **"Can you return the actual edits?"** Keep the full table (or Hirschberg's algorithm for linear space) and backtrack from `D[n][m]`, choosing the move that produced each value.
- **"What about Hindi or other scripts?"** Code points still split some visible characters (a consonant plus a vowel sign). For user-facing text, compare grapheme clusters with `Intl.Segmenter` and normalise with NFC first.
