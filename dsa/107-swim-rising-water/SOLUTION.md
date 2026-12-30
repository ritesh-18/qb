# 107 · Swim in Rising Water: Solution and analysis

## Why interviewers ask this

- **It tests whether you understand *why* Dijkstra works**, not just its code. The cost of a path here is a maximum, not a sum. Dijkstra still works, because "the highest cell so far" can only stay the same or go up as a path gets longer. Candidates who can explain that have understood the algorithm.
- **It has three good solutions.** Dijkstra, binary search on the answer plus BFS, and union-find in order of elevation. An interviewer can ask for one, then ask you to compare. Being able to switch between them is a strong signal.
- **Real-world link:** "bottleneck" paths are everywhere. The widest-bandwidth route in a network (maximise the smallest link capacity), the safest route for a heavy truck (maximise the lowest bridge weight limit), and the flattest hiking or wheelchair route (minimise the steepest slope, which is L3).

**At SDE-2 level, they expect you to:** see that the cost is a minimax, code one O(N log N) solution in 20 to 25 minutes, and describe the other two with their trade-offs.

## The key idea

Define the cost of a path as the highest cell on it. We want the path with the lowest cost.

**Dijkstra works with this cost.** It needs one property: extending a path can never make its cost smaller. Sums of non-negative numbers have that property, and so does `max`. So the node with the smallest tentative cost is final, exactly as in question 104. Replace `dist + w` with `max(cost, grid[next])`.

```
 grid            best cost to reach each cell
 0  2            0  2
 1  3            1  3      ◄── answer 3 (the end cell itself is 3)

 pop (0,0) cost 0   push (1,0) at max(0,1)=1, (0,1) at max(0,2)=2
 pop (1,0) cost 1   push (1,1) at max(1,3)=3
 pop (0,1) cost 2   (1,1) at max(2,3)=3, no improvement
 pop (1,1) cost 3   that's the target, return 3
```

You can stop the moment the target is popped, since its cost is then final.

## How to recognise this pattern

- "Minimise the maximum" or "maximise the minimum" along a path.
- Words like "bottleneck", "the lowest water level that lets you", "the smallest effort / slope / capacity such that a route exists".
- A yes/no check that gets easier as a threshold grows ("can I cross if t = 10?"). That monotonic shape means binary search on the answer also works.

Related problems: Path With Minimum Effort (L3), Path With Maximum Minimum Value, Network Delay Time (104, the sum version), Minimum Spanning Tree (106: the MST path between two nodes is always a minimax path).

## Approaches

**1. Brute force: try every t.** For each candidate t in increasing order, BFS over cells `<= t`. O(N) BFS times up to N candidates = O(N²). Too slow for 90,000 cells.

**2. Better: binary search on t, BFS per guess.** "Can I cross at time t?" is monotonic: if yes for t, then yes for any larger t. Binary search over the sorted distinct values needs O(log N) BFS runs: O(N log N). Easy to write and hard to get wrong.

**3. Optimal and direct: minimax Dijkstra.** O(N log N) with a heap. One pass, and it stops early when the target is popped.

**4. Also optimal: union-find in increasing order.** Sort cells (or, for L3, the edges between neighbours) by cost. Add them one by one, joining each with already-added neighbours. The first moment start and end are in the same set, the current cost is the answer. That's Kruskal's MST algorithm stopped early. O(N log N) for the sort.

**How to talk through it in an interview:** "The cost of a path is its highest cell, and I want to minimise it. The yes/no version, 'can I cross at time t?', is a BFS, and it's monotonic in t, so binary search gives O(N log N). More directly, max is non-decreasing along a path, so Dijkstra works with max instead of plus. I'll write Dijkstra, and I can do the union-find version too."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Minimax path in a grid | Dijkstra with `max` instead of `+`, start cost = `grid[0][0]`. |
| L2 | 300 × 300 grid | Heap with lazy deletion; cells as a flat index `r * cols + c`; typed `best` array. |
| L3 | Cost is the largest neighbour difference | Union-find over edges sorted by difference (Kruskal stopped early). Shows the second technique. |

### Why does the start cell count?

You're standing on `(0, 0)` at the start, so the water has to cover it too. Initialise its cost to `grid[0][0]`, not 0. Forgetting this fails `[[9, 0], [0, 0]]`, whose answer is 9.

### Why use a different technique for L3?

Both problems can be solved by either method. Writing L3 with union-find shows the other approach in working code. For L3 the "items" are edges between neighbouring cells (their weight is the height difference), while in L1 they're cells. That difference is the main thing to get right when adapting the union-find approach.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
best[0] = grid[0]![0]!;
heap.push(best[0]!, 0);
while (heap.size) {
  const [t, cell] = heap.pop();
  if (t > best[cell]!) continue;           // stale entry
  if (cell === target) return t;           // its cost is final once popped
  const r = Math.floor(cell / cols), c = cell % cols;
  for (let d = 0; d < 4; d++) {
    const nr = r + dr[d]!, nc = c + dc[d]!;
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
    const next = nr * cols + nc;
    const nt = Math.max(t, grid[nr]![nc]!);   // max, not +
    if (nt < best[next]!) { best[next] = nt; heap.push(nt, next); }
  }
}
```

L3 with union-find:

```ts
edges.sort((a, b) => a[0] - b[0]);          // [effort, cellA, cellB]
for (const [effort, a, b] of edges) {
  const ra = find(a), rb = find(b);
  if (ra !== rb) parent[ra] = rb;
  if (find(0) === find(total - 1)) return effort;
}
```

## Complexity

N = rows × cols cells, about 2N neighbour edges.

| Function | Time | Space |
| --- | --- | --- |
| `swimInWater` (Dijkstra) | O(N log N) | O(N) |
| binary search + BFS (alternative) | O(N log N) | O(N) |
| `minimumEffortPath` (union-find) | O(N log N) for the sort | O(N) |

## Common mistakes

1. **Summing values instead of taking the max.** That's a different problem.
2. **Starting the cost at 0 instead of `grid[0][0]`.**
3. **Plain BFS with a visited set**, ignoring costs. BFS finds the fewest moves, not the lowest maximum.
4. **DFS with backtracking over all paths.** Exponential.
5. **Binary searching over 0..maxValue with non-integer values**, or off-by-one bounds. Searching over the sorted distinct values avoids both.
6. **Union-find over cells for L3.** L3's cost lives on edges between cells, so sort edges, not cells.
7. **Assuming the grid is square.** The tests use rectangular grids.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| two classic examples | The core behaviour, including a long winding route. |
| single cell, high start, high end | Both ends count (mistake 2). |
| rectangle, equal values, forced detour | Non-square grids (mistake 7); a lower route that's longer wins (mistake 3). |
| `RangeError` cases | Empty, ragged and non-finite grids. |
| 300 random grids vs try-every-t brute force | Correctness across many shapes. |
| random 300 × 300 permutation | Speed: try-every-t would take billions of steps. |
| 301 × 300 snake maze | One very long route through the whole grid. |
| all-equal 300 × 300 grid | Many ties. |
| 20 grids of 25 × 25 vs brute force | Medium-size cross-check. |
| L3 classic examples, single cell, single row, negatives | The effort rules. |
| L3 300 random grids vs brute force | Correctness (mistake 6). |
| L3 200 × 200 grid | Speed. |

## How to test

```bash
cd practice/dsa
npm test -- 107
npx vitest 107                  # watch mode
npx vitest run 107 -t "L2"      # one level
npm run test:solution -- 107
```

## Follow-up questions to expect

- **"Return the path itself."** In Dijkstra keep `prev[cell]` when you improve `best`, then walk back from the target. With union-find you'd need a separate BFS at the final threshold.
- **"Many (start, end) queries on the same grid."** Build the minimum spanning tree once (union-find in increasing order). The minimax path between any two cells is the path between them in the MST, so each query is the maximum edge on a tree path. With binary lifting that's O(log N) per query.
- **"Diagonal moves are allowed."** Add four more directions. Nothing else changes.
- **"The grid is 100,000 × 100,000 and doesn't fit in memory."** Process it in tiles, or use the union-find approach in streaming order (sort cells by value externally, then add them in order). Geographic tools that compute flood fill and watershed basins handle terrain data this way.
- **"Which approach would you pick in production?"** Binary search plus BFS is the easiest to get right and reuse (the BFS is often already written). Dijkstra is the fastest single query. Union-find is best when many thresholds or queries are involved.
