# 127 · Longest Increasing Path in a Matrix: Solution and analysis

## Why interviewers ask this

- **It needs you to see a hidden DAG.** "Longest path" in a general graph is NP-hard, and many candidates freeze at that. The key observation is that moves only go to strictly larger values, so you can never come back to a cell: the graph has no cycles. On a DAG, longest path is easy. Interviewers want to hear you say that.
- **It mixes graphs and DP.** The usual solution is a DFS with a memo: "longest path starting here" = 1 + the best of the larger neighbours. It's a good check on whether you can put a cache on a recursive search and argue it's correct.
- **The production twist is real.** Recursion depth equals path length. On large inputs, the textbook DFS crashes in JavaScript, Python and (with smaller stacks) Java. Converting to an iterative topological order is a practical engineering skill, and L2 tests exactly that.

**At SDE-2 level, they expect you to:** explain why there are no cycles (so no visited set is needed), write memoised DFS in O(m·n), and, when asked about very large grids, explain the stack depth problem and the topological-sort alternative.

## The key idea

Let `len(cell)` = the number of cells on the longest increasing path **starting** at that cell.

```text
len(cell) = 1 + max( len(nb) for each neighbour nb with value > value(cell) )   (or 1 if there is none)
answer    = max over all cells of len(cell)
```

Because every step goes to a strictly larger value, the dependencies go "uphill" only and never loop. So each `len` can be computed once and reused.

```text
matrix         len (longest path starting here)
 9  9  4        1  1  2
 6  6  8        2  2  1
 2  1  1        3  4  2      ← 1 → 2 → 6 → 9
```

**Order of evaluation without recursion.** Cells with no larger neighbour ("peaks") have `len = 1`. Count, for every cell, how many larger neighbours it has. Put the peaks in a queue. When you take a cell from the queue, tell each *smaller* neighbour "one of your larger neighbours is done" and update its `len`. When a cell's count hits 0, all cells it could step to are done, so its `len` is final and it joins the queue. This is **Kahn's algorithm** for topological order, run from the peaks downhill.

## How to recognise this pattern

- A "longest" or "count" question on a graph, and the move rule makes cycles impossible (strictly increasing values, time moves forward, prerequisites).
- You'd write a DFS, and you notice the same cell is explored again from many starting points: that's the overlap that memoisation removes.
- Same pattern: **Longest path in a DAG**, **Course Schedule** (topological sort), **Number of Increasing Paths in a Grid** (count instead of max), **Longest Increasing Subsequence** (120; a DAG over indices), **Parallel Courses** (longest chain of prerequisites).

## Approaches

**1. Brute force DFS from every cell.** No memo. Each start explores every increasing path, which can be exponential (a grid with many branching uphill routes). The tests use it only on tiny grids.

**2. DFS with memoisation.** O(m·n) time and space: each cell is computed once, each edge checked a constant number of times.

```text
dfs(r, c):
  if memo[r][c]: return memo[r][c]
  best = 1
  for each neighbour (nr, nc) with value > value(r, c):
    best = max(best, 1 + dfs(nr, nc))
  memo[r][c] = best
```

No "visited" set is needed: you can't revisit a cell on an increasing path.

**3. Iterative topological order (Kahn).** Same O(m·n), but no recursion, so the snake grid works. This is what the solution uses.

**4. Sort cells by value.** Process cells from largest to smallest value; each cell's larger neighbours are already done. O(m·n · log(m·n)) because of the sort. Simple, iterative, slightly slower.

**How to talk through it:** "Longest path is hard in general, but steps go strictly uphill, so there are no cycles. Then `len(cell)` depends only on larger neighbours, and I can memoise a DFS. That's O(m·n). If paths can be very long, the recursion depth becomes a problem, so I'd switch to a topological order: peel peaks first, like Kahn's algorithm, or simply sort the cells by value."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Longest length | `len(cell)` = 1 + best larger neighbour. Strict comparison. Empty grid → 0. |
| L2 | 1000 x 1000, 250,000-deep paths | Kahn's algorithm from the peaks with typed arrays and an `Int32Array` queue. No recursion at all. |
| L3 | The path itself | Start at a cell with the maximum `len`, then repeatedly step to a larger neighbour whose `len` is exactly one less. |

### Why the path reconstruction works

If `len(cell) = k > 1`, then by definition some larger neighbour has `len = k - 1` (that's the one that gave the max). Following it keeps the "k cells left" invariant, so after `k - 1` steps you're at a peak with `len = 1`, having visited exactly `k` cells. No extra "parent" array is needed; the `len` values are enough.

### Why use typed arrays and a flat index

A 1000 x 1000 grid is a million cells. Arrays of arrays, `[r, c]` tuples in a queue, and `Map`s all allocate per cell and put pressure on the garbage collector. Flattening to `i = r * n + c` and using `Int32Array` for counts, lengths and the queue keeps everything in a few contiguous blocks of memory. The queue never needs more than `m·n` slots, since each cell enters exactly once.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important part:

```ts
// out[i] = number of strictly larger neighbours; peaks (out = 0) start with len 1.
for (let head = 0; head < tail; head++) {
  const i = queue[head]!;
  const r = (i / n) | 0, c = i - r * n;
  for (let d = 0; d < 4; d++) {
    const nr = r + DR[d]!, nc = c + DC[d]!;
    if (nr < 0 || nr >= m || nc < 0 || nc >= n) continue;
    const j = nr * n + nc;
    if (val[j]! >= val[i]!) continue;          // only smaller neighbours step up into i
    if (len[i]! + 1 > len[j]!) len[j] = len[i]! + 1;
    out[j] = out[j]! - 1;
    if (out[j] === 0) queue[tail++] = j;       // all of j's uphill options are final
  }
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `longestIncreasingPath` | O(m·n) | O(m·n) |
| `longestIncreasingPathCells` | O(m·n) + O(path length) | O(m·n) |

Each cell is queued once and looks at 4 neighbours twice (once to count, once when processed).

## Common mistakes

1. **Using `>=` instead of `>`.** Equal neighbours create cycles (`5 → 5 → 5 ...`) and break both correctness and the "no cycles" argument.
2. **Adding a visited set.** It's unnecessary, and if you mark cells visited *globally* you'll skip valid paths from other starts.
3. **Running a fresh DFS from every cell without a shared memo.** Correct, but exponential.
4. **Recursion on huge grids.** The snake grid needs a 250,000-deep stack; Node's default handles roughly ten thousand frames.
5. **Counting edges instead of cells.** The answer for a single cell is 1, not 0.
6. **Forgetting the empty grid** (`[[]]` has 0 columns; `matrix[0].length` exists but is 0).
7. **Starting Kahn's queue from the valleys** but storing "longest path starting here". If you go uphill from the minima, you compute "longest path *ending* here". That also works, but the reconstruction must then walk downhill and reverse.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | The recurrence. |
| empty, single cell | Mistakes 5 and 6. |
| equal values | Strictness (mistake 1). |
| negatives and ±10^15 | No assumptions about value ranges. |
| random vs brute force | General correctness. |
| 500 x 500 snake | 250,000-step path: only a non-recursive solution survives (mistake 4). |
| 700 x 700 random, 1000 x 1000 constant grid | Speed at full size, and the "all peaks" case. |
| long row, long column | Degenerate shapes, both directions. |
| L3 exact path for the unique case, validity on random grids | Reconstruction is valid and maximal. |
| L3 snake | Reconstruction is also iterative and linear. |

## How to test

```bash
cd practice/dsa
npm test -- 127
npx vitest 127                  # watch mode
npx vitest run 127 -t "L2"      # one level
npm run test:solution -- 127
```

## Follow-up questions to expect

- **"Allow diagonal moves."** Use 8 directions. Nothing else changes; the graph is still acyclic because of the strict increase.
- **"Count all increasing paths, modulo 1e9+7."** Same order, but `count(cell) = 1 + Σ count(larger neighbour)`, summed over all cells. That's LeetCode's "Number of Increasing Paths in a Grid".
- **"Non-strict: allow equal steps but no cell twice."** Now cycles are possible among equal values, and the problem becomes much harder in general (longest simple path). You'd compress each plateau of equal values into one node only if you may visit every cell of it, which depends on the exact rules. Say that it changes the problem class.
- **"The grid is too big for memory (a map tile server)."** Process it in tiles. Longest paths can cross tile borders, so you'd compute per-tile results for border cells and combine them, or run the topological peel in a streaming, external-memory way. Interviewers mostly want to hear that you see the cross-tile dependency.
- **"Why not raise the stack size?"** You can (`node --stack-size`), but it's fragile: limits differ per platform and thread, and worker threads have smaller stacks. Rewriting iteratively is the reliable fix.
