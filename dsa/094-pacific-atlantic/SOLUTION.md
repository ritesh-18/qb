# 094 · Pacific Atlantic Water Flow: Solution and analysis

## Why interviewers ask this

- **It tests one specific trick: reverse the direction of the search.** The obvious solution asks every cell "where can your water go?". The good solution asks each ocean "which cells can send water to you?". Spotting that reversal is what interviewers look for.
- **It introduces multi-source search.** Instead of starting a BFS from one cell, you start from every edge cell at once. The same idea shows up in Rotting Oranges (096), Walls and Gates (097) and many shortest-distance problems.
- **It is close to real terrain analysis.** Hydrology software (for example the flow-direction and watershed tools in GIS systems) computes where water drains, which basins connect, and which areas flood. The "walk uphill from the outlet" idea is how a watershed is traced.

**At SDE-2 level, they expect you to:** explain why the per-cell search is slow, reach the reverse multi-source BFS within a few minutes, and get the comparison direction (`>=` uphill) right on the first try.

## The key idea

Water flows **down** from a cell to the ocean. Turn it around: start **at** the ocean and walk **uphill**. A neighbour that is **at least as high** as the current cell could send its water down to it.

```text
 Pacific BFS starts from the top row and left column, and climbs.
 Atlantic BFS starts from the bottom row and right column, and climbs.
 Answer = cells reached by both.

  P P P P P              heights           reached by P    reached by A
  P 1 2 2 3 5 A          1 2 2 3 5         P P P P P       . . . . A
  P 3 2 3 4 4 A          3 2 3 4 4         P P P P P       . . . A A
  P 2 4 5 3 1 A    →     2 4 5 3 1         P P P . .       . . A A A
  P 6 7 1 4 5 A          6 7 1 4 5         P P . . .       A A A A A
  P 5 1 1 2 4 A          5 1 1 2 4         P . . . .       A A A A A
    A A A A A
```

Each BFS visits each cell at most once, so two searches cost O(R·C) in total.

## How to recognise this pattern

- "From which cells can you reach X?" where X is a **set** of places (an edge, all exits, all gates). Reverse it: search from X.
- Several targets that all must be reachable: run one search per target and intersect.
- Many starting points that all behave the same way: put them all in the queue at the start (multi-source BFS).

Same pattern: Surrounded Regions (095, search from the border), Rotting Oranges (096), Walls and Gates (097), Number of Enclaves, 01 Matrix.

## Approaches

**1. Search from every cell.** For each cell, run a DFS that goes downhill and records which edges it touches. O((R·C)²) in the worst case. On a flat 500 × 500 grid, each search visits all 250,000 cells: 62.5 billion steps.

**2. Search from every cell, with memoisation.** Tempting, but wrong in general: with equal heights the "can reach" relation has cycles, so you can't cache a result for a cell while you're still exploring it. Mention it as a trap.

**3. Reverse multi-source BFS (optimal).** O(R·C) time and space.

```text
for each ocean:
  seen = all false
  queue = every cell on the ocean's edges (mark seen)
  while queue: pop cell; for each neighbour n: if !seen[n] and h[n] >= h[cell]: mark, push
answer = cells seen by every ocean
```

**How to talk through it:** "Searching from each cell repeats work, and on a flat grid it's quadratic. Instead I'll search from the oceans. Water goes downhill, so going backwards I climb: I can step to a neighbour that's higher or equal. One BFS per ocean, then I keep the cells both reached."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Cells reaching both oceans | Reverse search from each ocean, intersect. Output in row-major order by scanning cells in order at the end. |
| L2 | 500 × 500 in linear time | BFS over typed arrays (`Int32Array` queue, `Uint8Array` seen), heights flattened into a `Float64Array`. |
| L3 | Any list of oceans | One BFS per ocean, and a counter per cell. A cell is in the answer if its counter equals the number of oceans. |

### Why a counter instead of two boolean arrays?

With two oceans, two `seen` arrays and an AND is fine. With k oceans, keeping k arrays costs k × R·C memory. A single `reachedBy` counter, incremented after each ocean's BFS, uses one array for any k, and a single reused `seen` array.

### Why `>=` and not `>`?

Water flows to equal-height neighbours. Reversed, you can climb to a neighbour of equal height. Using `>` breaks the flat-grid test.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
for (const ocean of oceans) {
  seen.fill(0);
  let head = 0, tail = 0;
  for (each cell on this ocean's edges) if (!seen[idx]) { seen[idx] = 1; queue[tail++] = idx; }
  while (head < tail) {
    const cell = queue[head++];
    for (each in-bounds neighbour n)
      if (!seen[n] && h[n] >= h[cell]) { seen[n] = 1; queue[tail++] = n; }
  }
  for (let i = 0; i < rows * cols; i++) if (seen[i]) reachedBy[i]++;
}
// then collect every i with reachedBy[i] === oceans.length, in index order
```

`pacificAtlantic` just calls `drainsToAll(heights, [['top', 'left'], ['bottom', 'right']])`.

## Complexity

| Part | Time | Space |
| --- | --- | --- |
| `pacificAtlantic` | O(R·C) | O(R·C) |
| `drainsToAll` with k oceans | O(k · R·C) | O(R·C) |

## Common mistakes

1. **Searching from every cell**, which is quadratic and times out on flat grids.
2. **Getting the direction wrong.** Going from the ocean, you move to neighbours that are **higher or equal**, not lower.
3. **Using `>` instead of `>=`**, so water can't cross flat areas.
4. **Forgetting that corner cells touch two edges.** The top-right cell touches the Pacific (top) and the Atlantic (right).
5. **Marking cells when popped instead of when pushed**, so cells are queued many times.
6. **Using `queue.shift()`**, which makes BFS quadratic in JavaScript.
7. **Returning cells in BFS order** when the caller expects row-major order. Collect them with a final scan.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| example | The standard answer. |
| empty grid | Edge case. |
| single cell, row, column | Every cell touches both oceans (mistake 4). |
| equal heights | Catches mistake 3. |
| pit in the middle | A low cell surrounded by higher ones reaches nothing. |
| 200 random grids vs brute force | Broad correctness; low maximum heights give lots of ties. |
| flat 500 × 500 | The quadratic approach takes far too long here (mistake 1). |
| 500 × 500 ramp | Checks direction (mistake 2) at scale: only the bottom row and right column reach the Atlantic. |
| large and negative heights | No assumptions about the value range. |
| L3 matches L1, left only, four edges | The generalisation is right. |
| L3 invalid oceans | `RangeError` for empty inputs. |
| L3 random oceans vs brute force | Broad correctness for any ocean layout. |

## How to test

```bash
cd practice/dsa
npm test -- 094
npx vitest 094                  # watch mode
npx vitest run 094 -t "L2"      # one level
npm run test:solution -- 094
```

## Follow-up questions to expect

- **"Use DFS instead of BFS."** Both work, since you only need reachability, not distance. Iterative DFS with a stack has the same complexity. Recursive DFS risks a stack overflow on big grids.
- **"Heights change one cell at a time. Keep the answer up to date."** Hard to do incrementally in general. A practical answer: recompute only the region whose reachability might change, by searching from the changed cell, or batch changes and recompute.
- **"Water can also flow diagonally."** Add the four diagonal neighbours. Everything else stays.
- **"What's the minimum height you must raise a cell to so it reaches both oceans?"** That becomes a shortest-path style problem (a modified Dijkstra, similar to "Swim in Rising Water"), where the cost is the highest point on the path.
- **"The map is a huge elevation raster."** Real hydrology tools process it in tiles and compute flow direction per cell (the D8 method), then accumulate flow. The reverse-search idea is the same, and tile borders are stitched afterwards.
