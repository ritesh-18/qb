# 129 · Edit Distance: Solution and analysis

## Why interviewers ask this

- **It's the best-known 2-D DP question, and it's genuinely useful.** Spell checkers ("did you mean…?"), fuzzy search in Elasticsearch and Lucene, DNA alignment, deduplicating customer names, and diff tools all rely on edit distance or close relatives. Interviewers like it because the solution is short but every line has a reason.
- **It has three transitions, and each must be justified.** Many candidates can write the recurrence from memory but can't say which neighbour means "insert" and which means "delete". Explaining that cleanly is a strong signal.
- **It has excellent follow-ups.** "Only tell me if it's within 2" (bounded/banded DP, used by fuzzy search with a typo limit), "show me the edits" (reconstruction), and "do it for a million words" (BK-trees, Levenshtein automata) let the interviewer probe as deep as they like.

**At SDE-2 level, they expect you to:** write the table version without bugs, explain the three moves, reduce memory to two rows, and either reconstruct the edits or describe how. Knowing the banded "within k" trick and naming real uses (spell check, fuzzy search) marks a strong candidate.

## The key idea

`D(i, j)` = edit distance between the first `i` characters of `a` and the first `j` of `b`. Look at the last characters:

```text
D(i, 0) = i                     (delete everything)
D(0, j) = j                     (insert everything)
if a[i-1] == b[j-1]:  D(i, j) = D(i-1, j-1)                 (keep, free)
else:                 D(i, j) = 1 + min( D(i-1, j-1),        (replace a[i-1] with b[j-1])
                                         D(i-1, j),          (delete a[i-1])
                                         D(i, j-1) )         (insert b[j-1])
```

`a = "horse"`, `b = "ros"`:

```text
          ""  r  o  s
     ""    0  1  2  3
     h     1  1  2  3
     o     2  2  1  2
     r     3  2  2  2
     s     4  3  3  2
     e     5  4  4  3   ← answer 3
```

A useful picture: you walk from the top-left to the bottom-right of this grid. Diagonal = keep or replace, down = delete, right = insert. The answer is the cheapest path.

**Is "keep when equal" always safe?** Yes. When the last characters match, `D(i-1, j-1) <= D(i-1, j) + 1` and `<= D(i, j-1) + 1` always hold (neighbouring cells differ by at most 1), so taking the free diagonal is never worse. You can say this, or just include the `min` with all three; both are correct.

## How to recognise this pattern

- "Minimum operations to transform one sequence into another" where operations are local (insert, delete, change one element).
- Fuzzy matching, typo tolerance, "how similar are these two strings".
- Same pattern: **LCS** (122, edit distance with only insert and delete), **One Edit Distance** (the `k = 1` case of L2), **Delete Operation for Two Strings**, **Minimum ASCII Delete Sum**, **Regular Expression Matching**.

## Approaches

**1. Brute force recursion.** At each mismatch, try all three operations. O(3^(m+n)). Hopeless beyond tiny inputs.

**2. Memoised recursion on `(i, j)`.** O(m·n) time and space.

**3. Bottom-up table.** O(m·n) time and space. Needed for reconstruction.

**4. Two rows (optimal for the distance).** O(m·n) time, O(min(m, n)) space. Row `i` needs row `i-1` and the current row's left neighbour.

**5. Banded DP for "within k" (L2).** Any cell with `|i - j| > k` costs at least `|i - j| > k`, so it can't be on a path of cost ≤ k. Only compute the `2k + 1` diagonals around the main one, and cap values at `k + 1`. O((m + n) · k). Stop early if a whole row exceeds `k`.

**How to talk through it:** "Compare the last characters. If they match, it's free. Otherwise I can replace, delete or insert, each costing 1, and I take the cheapest. The state is `(i, j)`: O(m·n). Each row only reads the previous one, so two rows are enough. If you only need to know whether it's within k, I'll restrict to a band around the diagonal."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Distance | Table recurrence with base cases `D(i,0) = i`, `D(0,j) = j`. |
| L2 | 5000 x 5000 in two rows; "within k" for 100,000-character strings | Rows sized by the shorter string (distance is symmetric). Banded DP over offsets `d = j - i + k`, capped at `k + 1`, with early exit. |
| L3 | The edits | Suffix table (`D[i][j]` = cost from `(i, j)` to the end), then walk forward choosing an operation whose cost matches. |

### How the band is stored

Row `i` only keeps cells `j` from `i - k` to `i + k`. Store them at offset `d = j - i + k`, from 0 to `2k`. Then for cell `(i, j)` at offset `d`:

```text
D(i-1, j-1)  → previous row, offset d        (diagonal)
D(i-1, j)    → previous row, offset d + 1    (delete)
D(i,   j-1)  → current row,  offset d - 1    (insert)
```

Anything outside the band is treated as `k + 1` ("too far"). The final answer is at row `m`, offset `n - m + k`, which exists only when `|m - n| <= k`; otherwise return `false` immediately.

### How the reconstruction chooses moves

With a suffix table, at `(i, j)` you know the optimal remaining cost `D[i][j]`. Try the moves in a fixed order (keep, replace, delete, insert) and take the first whose cost plus the remaining cost equals `D[i][j]`. That move is part of some optimal script, and the invariant holds all the way to the end.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function minDistance(a: string, b: string): number {
  if (b.length > a.length) [a, b] = [b, a];
  const n = b.length;
  let prev = new Int32Array(n + 1);
  let cur = new Int32Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      if (ca === b.charCodeAt(j - 1)) cur[j] = prev[j - 1]!;
      else cur[j] = 1 + Math.min(prev[j - 1]!, prev[j]!, cur[j - 1]!);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n]!;
}

// withinDistance, inner loop over the band
const diag = prev[d]!;
v = ca === b.charCodeAt(j - 1) ? diag : 1 + diag;
if (d + 1 < width) v = Math.min(v, 1 + prev[d + 1]!);   // delete
if (d > 0) v = Math.min(v, 1 + cur[d - 1]!);           // insert
if (v > CAP) v = CAP;
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `minDistance` | O(m·n) | O(min(m, n)) |
| `withinDistance` | O(m · k), plus an O(1) length check | O(k) |
| `editScript` | O(m·n) | O(m·n) |

## Common mistakes

1. **Wrong base cases.** `D(i, 0) = i` and `D(0, j) = j`, not 0. With zeros, `minDistance('', 'abc')` returns 0.
2. **Mixing up which neighbour is insert and which is delete.** The answer is still correct (the min is symmetric), but the edit script will be wrong, and the interviewer will ask.
3. **Forgetting to reset `cur[0] = i`** on each row of the rolling version.
4. **Adding 1 on a match.** A match is free.
5. **Banded DP without capping or without the length check.** If `|m - n| > k` the answer cell is outside the band; reading it gives garbage.
6. **Using a 5000 x 5000 nested `number[][]`.** It works, but it's slow and uses hundreds of MB. Two typed rows are enough for the distance.
7. **Reconstructing from a prefix table walking forwards.** You need to know the cost *remaining*, which is what a suffix table gives. (Or walk a prefix table backwards and reverse.)

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | The recurrence. |
| empty strings | Base cases (mistake 1). |
| equal strings, one change, case sensitivity | Matches are free (mistake 4). |
| random vs a plain full-table reference, symmetry | General correctness, and swapping arguments is safe. |
| 5000 x 5000 | Speed of the two-row version. |
| `withinDistance` vs reference for k = 0..6 | The band, the cap and the early exit give exactly `distance <= k`. |
| length gap > k, invalid k | Mistake 5 and input validation. |
| 100,000 characters with k = 20 | Only an O(n·k) solution finishes; the full table would need 10^10 cells. |
| `horse → ros`, empty inputs, identical strings | Script format and edge cases. |
| random scripts | Applying the script rebuilds `b`, consumes exactly `a`, and costs exactly the distance. |
| 2000-character script | Reconstruction speed. |

## How to test

```bash
cd practice/dsa
npm test -- 129
npx vitest 129                  # watch mode
npx vitest run 129 -t "L2"      # one level
npm run test:solution -- 129
```

## Follow-up questions to expect

- **"Spell-check against a dictionary of a million words."** Don't compute a million distances. Use a **BK-tree** (a metric tree: children keyed by distance, prune with the triangle inequality), a **Levenshtein automaton** (Lucene's fuzzy queries), or **SymSpell** (precompute deletions). All rely on a small maximum distance, which is why `withinDistance` matters.
- **"Different costs per operation"** (for example, replacing adjacent keyboard keys costs less). Replace the `1`s with `cost(op, chars)`. The structure is unchanged; the banded trick needs costs of at least 1 to stay valid.
- **"Allow swapping two adjacent characters"** (typos like `teh`). That's **Damerau–Levenshtein**: add `D(i-2, j-2) + 1` when `a[i-1] == b[j-2]` and `a[i-2] == b[j-1]`.
- **"Reconstruct with O(n) memory."** Hirschberg's divide and conquer: find where the optimal path crosses the middle row using a forward and a backward two-row pass, then recurse on both halves. O(m·n) time, O(min(m, n)) space.
- **"Is edit distance a metric?"** Yes, with unit costs: it's zero only for equal strings, symmetric, and satisfies the triangle inequality. That's exactly what BK-trees exploit.
