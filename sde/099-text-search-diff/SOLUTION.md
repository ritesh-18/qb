# 099 · Line Diff Tool: Solution and analysis

## Why interviewers ask this

- **It's dynamic programming with a real product attached.** LCS is a standard DP problem, but here you also have to turn the table back into a useful answer (the list of edits), which many candidates have never practised.
- **Diffs are everywhere in engineering tools.** `git diff`, GitHub pull requests, code review tools, config drift detection (Terraform plans), snapshot testing and document version history all depend on a line diff. Interviewers at developer-tool companies like to see whether you understand the tool you use every day.
- **It tests format discipline.** The unified format has off-by-one traps (1-based line numbers, the "count 0" rule, merging hunks). Getting the output byte-for-byte right is a good sign of care.

**At SDE-2 level, they expect you to:** write the O(N·M) LCS table and backtrack it correctly, produce correct unified output, and explain why the quadratic table doesn't scale. Knowing that Myers' algorithm exists, what D means and why it's fast for similar files is a strong signal. Writing Myers from memory is a bonus, not a requirement.

## The key idea

A diff is the complement of a longest common subsequence. Lines in the LCS are `equal`. Everything else in `a` is a `delete` and everything else in `b` is an `insert`. Maximising the LCS minimises the edits.

```
 a: A B C B D A B          dp[i][j] = LCS of a[i..] and b[j..]
 b: B D C A B A
                           walk from (0,0):
 LCS = B C B A (length 4)    a[i] == b[j]        → equal, i++, j++
                             dp[i+1][j] >= dp[i][j+1] → delete a[i], i++
 edits = 7 + 6 - 2·4 = 5     otherwise           → insert b[j], j++
```

Using **suffix** lengths lets you walk forwards and emit ops in order, with no reversing.

Myers looks at the same problem as a shortest path on a grid. Moving right deletes a line from `a`, moving down inserts a line from `b`, and a diagonal (equal lines) is free. It explores by number of edits `d = 0, 1, 2, ...`, and for each diagonal `k = x − y` only remembers the furthest point reached. When the files are similar, D is small and it finishes after very little work. This is the default algorithm in Git and GNU diff.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | LCS diff | Suffix DP table in one flat `Int32Array`. Deletes before inserts on ties, so output is deterministic. |
| L2 | Unified format | Precompute "old lines before op i" and "new lines before op i" so each hunk header is two subtractions. Merge changes when the gap is at most 2·context. |
| L3 | Myers, `applyPatch` | Save a window `v[-d..d]` at each step so you can backtrack. Patch applies at exact positions and checks every context and delete line. |

### Why `''` is zero lines

`''.split('\n')` is `['']`, one empty line. If you use that, an empty file and a file with one blank line look the same, and round trips break. Defining `''` as zero lines (and keeping the trailing `''` for `'a\n'`) makes `join('\n')` the exact inverse of `splitLines`.

### The "count 0" rule

In GNU's unified format, `@@ -5,0 +6,2 @@` means "after old line 5, insert two lines". When a range is empty, its start is the line *before* it. `applyPatch` has to use the same rule: the hunk position is `oldStart` when `oldCount` is 0, otherwise `oldStart − 1`. Getting this wrong only shows up for pure inserts, which is why the round-trip test uses context 0.

### Strict versus fuzzy patching

Real `patch` and `git apply` search nearby lines when the header position doesn't match (an "offset"), and can ignore some context ("fuzz"). That's convenient but can apply a change in the wrong place. This solution is strict: any mismatch throws `PatchConflictError`. Being strict and explicit is the right default for an interview, and you can mention fuzz as an extension.

## Solution

See [`solution/index.ts`](./solution/index.ts). The L1 backtrack:

```ts
while (i < n && j < m) {
  if (A[i] === B[j]) { ops.push({ type: 'equal', line: A[i]! }); i++; j++; }
  else if (dp[(i + 1) * w + j]! >= dp[i * w + j + 1]!) ops.push({ type: 'delete', line: A[i++]! });
  else ops.push({ type: 'insert', line: B[j++]! });
}
while (i < n) ops.push({ type: 'delete', line: A[i++]! });
while (j < m) ops.push({ type: 'insert', line: B[j++]! });
```

Hunk grouping in L2:

```ts
while (c + 1 < changes.length && changes[c + 1]! - last - 1 <= 2 * context) last = changes[++c]!;
const start = Math.max(0, first - context);
const end = Math.min(ops.length, last + context + 1);
const oldCount = oldBefore[end]! - oldBefore[start]!;
const oldStart = oldCount === 0 ? oldBefore[start]! : oldBefore[start]! + 1;
```

The Myers forward pass. `v[off + k]` is the furthest `x` on diagonal `k`:

```ts
for (let d = 0; d <= max; d++) {
  trace.push(v.slice(off - d, off + d + 1));          // snapshot for backtracking
  for (let k = -d; k <= d; k += 2) {
    const down = k === -d || (k !== d && v[off + k - 1]! < v[off + k + 1]!);
    let x = down ? v[off + k + 1]! : v[off + k - 1]! + 1;   // down = insert, right = delete
    let y = x - k;
    while (x < n && y < m && A[x] === B[y]) { x++; y++; }  // follow the free diagonal ("snake")
    v[off + k] = x;
    if (x >= n && y >= m) { finalD = d; break outer; }
  }
}
```

The backtrack walks `d` downwards, works out which neighbouring diagonal it came from using the snapshot, emits the equal lines of the snake, then the one insert or delete.

## Complexity

N and M are the line counts, D the number of edits.

| Operation | Time | Space |
| --- | --- | --- |
| `lcsLength` | O(N·M) | O(M) with two rolling rows |
| `diffLines` | O(N·M) | O(N·M) for the table (needed to backtrack) |
| `unifiedDiff` | O(N·M) + O(N + M) formatting | O(N + M) output |
| `myersDiff` | O((N + M) · D) | O(D²) for the snapshots, plus O(N + M) |
| `applyPatch` | O(N + patch length) | O(N) |

## Common mistakes

1. **Backtracking a prefix DP table forwards.** With `dp[i][j]` = LCS of *prefixes*, you must walk from the end and reverse. Mixing the two gives nonsense diffs.
2. **Treating `''` as one line.** Empty-file cases and trailing newlines then fail to round-trip.
3. **1-based versus 0-based line numbers** in hunk headers, and forgetting the "count 0" rule for pure inserts or deletes.
4. **Wrong hunk merging.** Comparing the gap with `context` instead of `2 × context`, or off by one, so two hunks overlap or a hunk repeats lines.
5. **Using a 2D array of arrays for the DP table.** It works, but allocates N small arrays. A flat typed array is faster and uses far less memory.
6. **Running the O(N·M) table on big files.** Two 100,000-line files need 10 billion cells. Mention Myers, or at least trimming the common prefix and suffix first, which removes most of the work in real edits.
7. **A patch that doesn't verify context.** Applying blindly at a line number silently corrupts a file that has changed since the diff was made.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| `lcsLength` on the classic example | The DP itself is right before any backtracking. |
| changed line → delete then insert | The tie rule is followed, so output is predictable. |
| identical texts, empty texts | Boundaries and the `''` rule. |
| random inputs rebuild both sides, equal count = LCS | A property test over 200 seeded cases: correct *and* minimal. |
| separate hunks / merged hunks | Exact output format and the `2 × context` merge rule. |
| nothing changed → `''` | No header for an empty diff. |
| start 0 for empty ranges | The GNU "count 0" convention. |
| context 0, `formatUnified` | The tightest hunks and the reusable formatter. |
| negative context | Input validation. |
| Myers minimal on random inputs | Same edit count as LCS on 200 seeded cases. |
| Myers on 20k lines | An O(N·M) solution can't pass this in time or memory. |
| `applyPatch` round trip | 450 seeded combinations of texts and contexts. |
| trailing newline, empty patch | Real files end with `\n`. |
| conflicts | Changed context or a hunk past the end is detected, not applied. |

## How to test

```bash
cd practice/sde
npm test -- 099
npx vitest 099                  # watch mode
npx vitest run 099 -t "L2"      # one level
npm run test:solution -- 099
```

## Follow-up questions to expect

- **"Git's diffs sometimes look wrong, e.g. a moved function shows as a big delete and insert. How would you improve that?"** Minimal isn't always readable. **Patience diff** first matches lines that are unique in both files (like function signatures), then diffs between those anchors. **Histogram diff** (Git's option) is a faster variant. Move detection is a separate pass that pairs deleted and inserted blocks with the same content.
- **"How would you diff two 2 GB log files?"** Trim the common prefix and suffix, hash each line to an integer so comparisons are cheap, and use Myers' linear-space variant (divide and conquer on the middle snake), which needs O(N + M) memory. If the files are mostly different, report that rather than computing a huge diff.
- **"How does collaborative editing (Google Docs) differ?"** It doesn't diff after the fact. It sends operations as they happen and merges concurrent ones using **operational transformation** or **CRDTs**. Diffs are still used for version history.
- **"Word-level or character-level diff?"** Run the same algorithm on tokens instead of lines. GitHub does a line diff first, then a word diff inside changed line pairs to highlight what changed.
- **"How would you make `applyPatch` tolerant of small changes?"** Search for the hunk's context within a window around the stated line (offset), then allow dropping the outermost context lines (fuzz). Report where it applied, and refuse if the context matches in more than one place.
