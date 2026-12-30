# 091 · Number of Islands: Solution and analysis

## Why interviewers ask this

- **It is the entry ticket to graph problems.** A grid is a graph in disguise: every cell is a node, and it has edges to its four neighbours. If you see that, the problem becomes "count the connected components", and a whole family of questions opens up (questions 093 to 097 in this track are all variations).
- **It tests whether you can write a flood fill without bugs.** Bounds checks, marking cells as visited at the right moment, and not counting diagonals. These are small things, and they are exactly where candidates slip.
- **It hides a production trap.** The neat recursive answer crashes on a large grid, because JavaScript's call stack holds only around ten thousand frames. Interviewers at senior levels like to ask, "what happens with a 1,000 × 1,000 map?"
- **It shows up in real systems.** Image editors use flood fill for the "paint bucket" tool. Map and game engines group connected tiles. Image processing calls it "connected-component labelling", used for example to find separate objects in a scanned document.

**At SDE-2 level, they expect you to:** write a correct BFS or DFS in about 10 minutes, explain why it is O(rows × cols), mention the recursion-depth problem without being prompted, and handle the "islands added one by one" follow-up with union-find.

## The key idea

Scan every cell. When you find land that you haven't visited yet, you have found a **new island**: add one to the count, then flood out from that cell and mark the whole island as visited, so you never count it again.

```text
 scan ►  1 1 0 0 0        first unvisited land at (0,0): count = 1, flood marks the A cells
         1 1 0 0 0
         0 0 1 0 0        A A . . .
         0 0 0 1 1        A A . . .
                          . . B . .   (2,2): count = 2
                          . . . C C   (3,3): count = 3
```

Each cell is visited a constant number of times (once by the scan, at most four times as a neighbour), so the total work is O(rows × cols).

## How to recognise this pattern

- The input is a **grid** or a map, and the question talks about **regions, areas, groups, blobs or connected pieces**.
- Words like "adjacent", "connected", "spreads to its neighbours", "reachable".
- The answer is a count or a size of groups, not a shortest path. (A shortest path points to BFS specifically, as in question 096.)

Other problems that use the same flood fill: Max Area of Island (093), Surrounded Regions (095), Flood Fill (LeetCode 733), Number of Closed Islands, Count Sub Islands.

## Approaches

**1. Recursive DFS that sinks the land.** O(R·C) time. The classic textbook answer.

```ts
function dfs(r, c) {
  if (out of bounds || grid[r][c] !== 1) return;
  grid[r][c] = 0;            // "sink" it so it's not visited again
  dfs(r+1,c); dfs(r-1,c); dfs(r,c+1); dfs(r,c-1);
}
```

Two problems: it **changes the caller's grid**, and on a big island the recursion goes hundreds of thousands of calls deep and crashes.

**2. Iterative DFS or BFS with a separate `seen` array.** O(R·C) time and O(R·C) extra space. Push the starting cell onto a stack, mark it seen, and loop: pop a cell, push its unseen land neighbours. No recursion, no mutation. This is the L1 and L2 answer.

**3. Union-find.** O(R·C · α) time, where α (the inverse Ackermann function) is at most 4 for any realistic input, so in practice it is constant. Treat each land cell as its own set and union it with its land neighbours; the number of sets left is the answer. It is not better for the one-shot problem, but it is the right tool when land **arrives over time** (L3).

**How to talk through it:** "It's connected components on a grid. I'll scan, and each time I find unvisited land I'll count it and flood it. I'll use an explicit stack because recursion can go a million calls deep on a 1000 × 1000 map, and a separate visited array so I don't mutate the input." That one sentence covers correctness, complexity and both traps.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Count islands, don't mutate | Flood fill with a `seen` array instead of overwriting the grid. |
| L2 | 1,000 × 1,000 grids, deep islands | Explicit stack (an `Int32Array` of cell indexes). Mark cells when **pushed**, so each cell enters the stack at most once and the stack can be pre-sized. |
| L3 | Land added one cell at a time | Union-find. Each new cell starts as its own island (+1), and each successful union with a land neighbour removes one (−1). |

### Why mark when pushed, not when popped?

If you mark a cell as seen only when you pop it, the same cell can be pushed by up to four neighbours before it is popped. The answer is still right, but the stack grows larger than the grid, and the work goes up. Marking on push guarantees every cell is pushed once.

### Why flatten `(r, c)` into one number?

`r * cols + c` turns a cell into a single integer. Typed arrays of integers are much faster and smaller than arrays of `[r, c]` pairs, which allocate a new object per cell. On a million cells that difference is visible.

### Why union-find for L3?

After each new land cell, only that cell's four neighbours can change the island count. Recounting the whole grid each time costs O(R·C) per addition, so O((R·C)²) for a full grid, which is 8 billion steps for 300 × 300. Union-find answers "are these two cells already in the same island?" in nearly O(1), so the total is nearly O(k) for k additions.

## Solution

See [`solution/index.ts`](./solution/index.ts). The core of L1 and L2:

```ts
const seen = new Uint8Array(rows * cols);
const stack = new Int32Array(rows * cols);
for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) {
    const start = r * cols + c;
    if (grid[r][c] !== 1 || seen[start]) continue;
    islands++;
    let top = 0;
    stack[top++] = start;
    seen[start] = 1;
    while (top > 0) {
      const cell = stack[--top];
      const cr = (cell / cols) | 0, cc = cell - cr * cols;
      // for each of the 4 neighbours inside the grid: if land and not seen, mark and push
    }
  }
}
```

L3, union-find with path compression and union by size:

```ts
for (const [r, c] of positions) {
  const idx = r * cols + c;
  if (parent[idx] !== -1) { result.push(islands); continue; } // already land
  parent[idx] = idx; size[idx] = 1; islands++;
  for (const each land neighbour n) {
    let a = find(idx), b = find(n);
    if (a === b) continue;                 // already the same island
    if (size[a] < size[b]) [a, b] = [b, a];
    parent[b] = a; size[a] += size[b];
    islands--;
  }
  result.push(islands);
}
```

## Complexity

| Part | Time | Space |
| --- | --- | --- |
| L1 / L2 `numIslands` | O(R·C) | O(R·C) for `seen` and the stack |
| L3 `numIslandsII` | O(R·C + k · α(R·C)), about O(R·C + k) | O(R·C) |

If you are allowed to mutate the grid, the `seen` array goes away, but the stack can still hold O(R·C) cells in the worst case.

## Common mistakes

1. **Recursive DFS on a big grid.** It works on every small example and then crashes with "Maximum call stack size exceeded" on a large, snake-shaped island.
2. **Overwriting the input** to mark visited cells, when the caller still needs it. Always ask the interviewer whether mutation is allowed.
3. **Counting diagonal cells as neighbours.** Read the problem: here only four directions count.
4. **Marking visited on pop instead of on push**, which makes the stack grow beyond R·C entries and breaks a fixed-size stack.
5. **Assuming `grid[0]` exists.** An empty grid has no first row; check `rows === 0` first.
6. **In L3, forgetting duplicate positions.** Adding the same cell twice must not add a new island.
7. **In L3, decrementing the count for every land neighbour** instead of only when the union actually joins two different sets. Two neighbours can already belong to the same island.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| example grid | The core behaviour. |
| empty and all-water grids | Edge cases, including `[[]]` with no columns. |
| single cell, single row, single column | Bounds checks at the edges. |
| diagonals don't join | Catches eight-direction neighbour lists (mistake 3). |
| U-shaped island | A row-by-row scan meets this island twice; the flood must connect it. |
| does not change the input | Catches the "sink the land" shortcut (mistake 2). |
| 300 random grids vs brute force | Broad correctness against a simple, obviously right reference. |
| 1000 × 1000 all land, snake, checkerboard | Performance and recursion depth (mistake 1). |
| L3 example, duplicates, four-way merge | The union-find bookkeeping (mistakes 6 and 7). |
| L3 random vs recount | The online answer must match a full recount after every step. |
| L3 90,000 additions | Recounting after each step is far too slow here. |

## How to test

```bash
cd practice/dsa
npm test -- 091
npx vitest 091                  # watch mode
npx vitest run 091 -t "L2"      # one level
npm run test:solution -- 091
```

## Follow-up questions to expect

- **"The grid is too big for memory, for example a satellite image streamed row by row."** Process two rows at a time with union-find on the current row's segments, and keep a count of components that are "closed" (not touching the next row). This is the classic two-pass connected-component labelling algorithm used in image processing.
- **"Count islands with eight-way connectivity."** Use eight neighbour offsets instead of four. Nothing else changes.
- **"Count distinct island shapes."** For each island, record the cells relative to its first cell (or the path signature of the DFS), and put the normalised shape in a set. That's LeetCode 694.
- **"Cells can also turn back into water."** Union-find does not support deleting easily. Options: process the timeline in reverse (removals become additions), or recompute only the affected island with a local BFS.
- **"Run this on a distributed system."** Split the grid into tiles, count islands inside each tile, then merge islands that cross tile borders with union-find on the border cells. That's how large raster processing jobs are usually split.
