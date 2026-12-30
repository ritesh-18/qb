# 122 · Longest Common Subsequence: Solution and analysis

## Why interviewers ask this

- **It's the template for every "two strings" DP.** Edit distance (129), interleaving strings (126), distinct subsequences (128), shortest common supersequence and minimum deletions to make two strings equal all use the same table: rows for prefixes of `a`, columns for prefixes of `b`. If you can explain LCS clearly, the interviewer knows you can handle the family.
- **It's real software.** `git diff`, `diff`, code review tools and document comparison all start from an LCS-style alignment of lines. Bioinformatics aligns DNA with closely related algorithms. When you say "this is how diff works", the question stops being abstract.
- **It tests three separate skills:** finding the recurrence, reducing memory (L2) and reconstructing the answer (L3). Many candidates can do the first and freeze on the third.

**At SDE-2 level, they expect you to:** derive the recurrence with a clear reason for each case, code the table version without index bugs, shrink it to two rows when asked, and rebuild one LCS by walking the table. Mentioning that real diff tools use Myers' algorithm (faster when the files are similar) is a strong extra.

## The key idea

Let `L(i, j)` be the LCS length of the first `i` characters of `a` and the first `j` characters of `b`. Look at the last characters:

```text
if a[i-1] == b[j-1]:  L(i, j) = L(i-1, j-1) + 1     (use the shared character)
else:                 L(i, j) = max(L(i-1, j), L(i, j-1))   (drop one of the two)
L(0, j) = L(i, 0) = 0
```

Table for `a = "abcde"`, `b = "ace"`:

```text
        ""  a  c  e
   ""    0  0  0  0
   a     0  1  1  1
   b     0  1  1  1
   c     0  1  2  2
   d     0  1  2  2
   e     0  1  2  3   ← answer
```

Why is "use the shared character" always safe when the last characters match? Any LCS that doesn't end with that character can be changed to end with it without getting shorter. That one exchange argument is what interviewers want to hear.

## How to recognise this pattern

- Two sequences, and the question is about **keeping order while skipping elements**: longest shared, fewest deletions, fewest edits, "can A be formed from B".
- A brute force that tries every subsequence (2^n) is obviously too slow, and the decision at each step only depends on "where am I in A, where am I in B". That pair `(i, j)` is your DP state.
- Same pattern: **Edit Distance** (129), **Shortest Common Supersequence**, **Delete Operation for Two Strings**, **Uncrossed Lines**, **Longest Palindromic Subsequence** (LCS of a string and its reverse).

## Approaches

**1. Brute force.** Generate every subsequence of the shorter string (2^m) and check each against the other in O(n). Time O(2^m · n). Only for tiny inputs; the tests use it as a reference up to 12 characters.

**2. Plain recursion on `(i, j)`.** `lcs(i, j)` with the recurrence above. Exponential, because `lcs(i-1, j-1)` is reached through many routes.

**3. Memoised recursion or full table.** O(m·n) time, O(m·n) space. Two 5000-character strings need a 25-million-cell table, which is about 100 MB as 32-bit integers. It works, but it's heavy.

**4. Two rolling rows (optimal for length).** Row `i` only reads row `i-1`, so keep `prev` and `cur`, and size them by the shorter string. O(m·n) time, O(min(m, n)) space.

```text
for each char ca of a:
  for j in 1..n:
    cur[j] = ca == b[j-1] ? prev[j-1] + 1 : max(prev[j], cur[j-1])
  swap(prev, cur)
```

**How to talk through it:** "Brute force is all subsequences. A smarter recursion compares the last characters, which gives me three cases. The state is just two indices, so there are m·n states: memoise. Row `i` only needs row `i-1`, so two rows are enough. If you want the actual string I need the full table or a divide-and-conquer trick."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Length of the LCS | Table DP over prefixes. |
| L2 | 5000 x 5000 fast, O(min(m, n)) memory | Two `Int32Array` rows sized by the shorter string; compare with `charCodeAt`. Swap rows instead of allocating. |
| L3 | Rebuild one LCS; line diff | Fill a **suffix** table (`T[i][j]` = LCS of `a[i..]`, `b[j..]`) so the rebuild walks forwards from `(0, 0)`. The same walk, emitting `keep/delete/insert`, is a minimal diff. |

### Why reconstruction needs more than two rows

Two rows tell you the length, but to rebuild the string you must know, at every cell on the path, which case was taken. That information lives in rows you've already thrown away. Your options:

- Keep the full table: O(m·n) memory. Fine up to a few thousand characters (what L3 asks for).
- **Hirschberg's algorithm:** compute the middle row's forward and backward scores with two rows each, find the column where the optimal path crosses the middle, and recurse on the two halves. O(m·n) time, O(min(m, n)) space. Mentioning it by name is enough in most interviews.

### Why the suffix table makes the walk simple

With `T[i][j]` defined on suffixes, at `(i, j)`:

- characters equal → this character is in an LCS, emit it, move to `(i+1, j+1)`;
- otherwise move to whichever of `(i+1, j)` and `(i, j+1)` has the larger value.

You get the output in order, without reversing at the end. With a prefix table you walk from `(m, n)` backwards and reverse the result. Both are fine; pick one and be consistent with indices.

### From LCS to diff

Every character (or line) of `a` that is not in the LCS must be deleted, and every one of `b` that is not in it must be inserted. So the minimal diff is "walk the LCS; output `delete` for skipped lines of `a`, `insert` for skipped lines of `b`". The number of changes is `m + n - 2·LCS`, which is as small as it can be.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function lcsLength(a: string, b: string): number {
  if (b.length > a.length) [a, b] = [b, a];        // b is now the shorter string
  const n = b.length;
  if (n === 0) return 0;
  let prev = new Int32Array(n + 1);
  let cur = new Int32Array(n + 1);
  for (let i = 1; i <= a.length; i++) {
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      if (ca === b.charCodeAt(j - 1)) cur[j] = prev[j - 1]! + 1;
      else cur[j] = Math.max(prev[j]!, cur[j - 1]!);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n]!;
}

// diff: walk the suffix table
while (i < a.length && j < b.length) {
  if (a[i] === b[j]) { ops.push({ type: 'keep', line: a[i]! }); i++; j++; }
  else if (t[(i + 1) * w + j]! >= t[i * w + j + 1]!) { ops.push({ type: 'delete', line: a[i]! }); i++; }
  else { ops.push({ type: 'insert', line: b[j]! }); j++; }
}
// then flush the leftovers of a as deletes and of b as inserts
```

Note that `cur[0]` is never written, so it stays 0 after every swap. That's the base case `L(i, 0) = 0` for free.

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `lcsLength` | O(m·n) | O(min(m, n)) |
| `lcsString` | O(m·n) + O(m+n) walk | O(m·n) |
| `diffLines` | O(m·n) line comparisons | O(m·n) |

## Common mistakes

1. **Confusing subsequence with substring.** Longest common *substring* needs contiguous characters and resets to 0 on a mismatch. Different recurrence.
2. **Off-by-one between table and string indices.** `L[i][j]` talks about `a[i-1]` and `b[j-1]`. Mixing these up is the most common bug.
3. **On a match, taking `max(L(i-1,j), L(i,j-1), L(i-1,j-1)+1)` and thinking it's needed.** It isn't wrong, but saying why the diagonal alone is enough shows you understand the exchange argument.
4. **Sizing the rolling rows by the longer string.** That works, but it misses the O(min(m, n)) requirement, and with a 400,000-character string it wastes memory.
5. **Trying to reconstruct from two rows.** The choices are gone. Keep the table or use Hirschberg.
6. **Using `number[][]` for 25 million cells.** Nested JavaScript arrays of that size are slow and memory hungry. Typed arrays are compact and much faster.
7. **Forgetting the leftovers** after the main diff loop, so trailing deletes or inserts disappear.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples, empty strings, single characters | Base cases and the two branches of the recurrence. |
| repeated letters (`'aaaa'` vs `'aa'`), symmetry | Duplicates must not be double-counted. |
| random strings vs a 2^n brute force | General correctness against a reference that can't share your bug. |
| two 5000-character strings | Performance: O(m·n) passes; any exponential approach never finishes. |
| 400,000 vs 4 characters | Memory: sizing by the shorter string matters. |
| `lcsString` random checks | The result is common to both strings and as long as the brute-force answer. |
| `diffLines` rebuild tests | `keep+delete` = `a`, `keep+insert` = `b`, and `keep` count = LCS, so the diff is valid **and** minimal. |
| 2000-character reconstruction | The full table approach is fast enough for L3 sizes. |

## How to test

```bash
cd practice/dsa
npm test -- 122
npx vitest 122                  # watch mode
npx vitest run 122 -t "L2"      # one level
npm run test:solution -- 122
```

## Follow-up questions to expect

- **"How does `git diff` actually do this?"** It uses Myers' O((m+n)·D) algorithm, where D is the number of edits. For files that are mostly the same, D is small, so it's much faster than the full table. Git also offers patience and histogram diff, which first match lines that appear exactly once, giving more readable diffs for code.
- **"Return all LCS strings."** Walk the table with DFS and branch when both neighbours have the same value. Use a set to remove duplicates and warn that the count can be exponential.
- **"LCS of three strings?"** Add a third dimension: O(m·n·p) time. The same recurrence with three cases for dropping a character.
- **"What if the strings are 10^6 long?"** O(m·n) is 10^12, too slow. If the alphabet is large and matches are rare, Hunt–Szymanski reduces it to LCS → LIS on match positions (O((r + n) log n) where r is the number of matching pairs). Otherwise you approximate, or chunk with anchors (unique lines) as patience diff does.
- **"Minimum deletions to make two strings equal?"** `m + n - 2·LCS`. The interviewer wants to see you reuse the result instead of writing a new DP.
