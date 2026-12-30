# 097 · Walls and Gates: Solution and analysis

## Why interviewers ask this

- **It separates "BFS from each source" from "BFS from all sources".** The natural first answer runs a BFS from every gate. It's correct, and it's O(gates × cells). Interviewers want you to notice that one multi-source BFS solves all of it in O(cells).
- **It tests in-place updates with sentinel values.** The grid uses `INF` to mean "not yet reached", which is also the BFS's visited check. Using the input as the state is elegant, but you must understand why it's safe.
- **It's a real "nearest facility" problem.** Delivery apps assign each area to its nearest warehouse or dark store, ride-hailing systems find the nearest driver on a city grid (Uber's H3 hexagon grid is used for this kind of lookup), games compute distance fields so enemies can walk towards the player, and robotics uses the same "distance transform" for path planning.

**At SDE-2 level, they expect you to:** reach multi-source BFS quickly, implement it without bugs, explain why the first visit is the shortest distance, and, for L3, reason about tie-breaking.

## The key idea

Put **every gate** in the queue at distance 0, then run one BFS. Cells come out of the queue in order of distance, so the first time a room is reached, the distance is the shortest possible, and it came from the nearest gate.

```text
 I  -1   0   I         queue at start: (0,2), (3,0)       3  -1   0   1
 I   I   I  -1         level 1: (1,2) (0,3) (2,0)         2   2   1  -1
 I  -1   I  -1    →    level 2: (1,1) (2,2) (1,0)    →    1  -1   2  -1
 0  -1   I   I         level 3: (3,2) (0,0)               0  -1   3   4
                       level 4: (3,3)
```

The sentinel `INF` is the visited check: a room that's still `INF` hasn't been reached. Once it gets a number, it never changes, because nothing later in the queue can be closer.

### Ties come free if gates are seeded in order

Seed the gates in row-major order. Level 1 cells are then queued in the order of their gates, and so on: each level of the queue stays sorted by gate. The first parent to reach a room is therefore the one with the earliest gate, which is exactly the tie-break rule. No extra comparisons are needed. (The tests check this against a brute force on thousands of random grids.)

## How to recognise this pattern

- "Distance to the **nearest** X" for every cell, where there are many X's.
- Unweighted moves (each step costs 1).
- Several sources that are all equivalent starting points.

Same pattern: Rotting Oranges (096), 01 Matrix, As Far from Land as Possible, Shortest Distance from All Buildings (the reverse: one BFS per building, summed), the "distance transform" in image processing.

## Approaches

**1. BFS from every empty room to the nearest gate.** O(cells²). Very slow.

**2. BFS from every gate, keep the minimum per room.** O(gates × cells). Better, and it's the natural first answer. With 800 gates on 640,000 cells it's half a billion steps.

**3. Multi-source BFS (optimal).** O(cells). Seed all gates, then run one BFS.

```text
queue = all gates (row-major order)
while queue:
  u = pop
  for each neighbour v inside the grid:
    if rooms[v] == INF: rooms[v] = rooms[u] + 1; push v
```

**How to talk through it:** "If I BFS from each gate, I repeat a lot of work. All gates are equivalent starting points, so I can start them together. Then BFS visits rooms in order of distance to the nearest gate, and the first value I write is final."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Fill distances in place | Multi-source BFS; `INF` means "not visited". Write the results back into the same row arrays. |
| L2 | Hundreds of gates, 640,000 cells | One BFS, flat typed arrays, no `shift()`. Cost doesn't depend on the number of gates. |
| L3 | Which gate, with ties | Carry a `src` (gate index) along with the distance. Seeding gates in row-major order makes the first discovery the correct tie-break. |

### Why compute in a typed array and copy back?

Working on flat `Int32Array`s is faster than indexing `rooms[r][c]` in the inner loop, and the same BFS serves both L1 (write back into `rooms`) and L3 (build new grids, leave `rooms` alone). `INF` is 2³¹ − 1, which fits in an `Int32Array`.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
for (each cell, row-major) {
  if (gate) { dist[idx] = 0; src[idx] = idx; queue[tail++] = idx; }
  else dist[idx] = (wall ? WALL : INF);
}
while (head < tail) {
  const u = queue[head++];
  const next = dist[u] + 1;
  for (each in-bounds neighbour v) {
    if (dist[v] === INF) {          // walls (-1) and visited cells are skipped
      dist[v] = next;
      src[v] = src[u];              // inherit the gate
      queue[tail++] = v;
    }
  }
}
```

`wallsAndGates` copies `dist` back into `rooms`. `nearestGate` turns `dist` and `src` into new grids, with `src = -1` becoming `null`.

## Complexity

| Part | Time | Space |
| --- | --- | --- |
| `wallsAndGates` | O(R·C), independent of the number of gates | O(R·C) for the queue (in place for the answer) |
| `nearestGate` | O(R·C) | O(R·C) |

## Common mistakes

1. **A BFS per gate**, which is O(gates × cells) and times out on L2.
2. **DFS instead of BFS.** DFS reaches rooms by long paths first; you then have to keep updating, which can be exponential in bad cases.
3. **Checking "not a wall" but not "still INF"** before writing, so rooms are overwritten with larger values or queued many times.
4. **Treating gates as passable but overwriting them**, or walking through walls.
5. **Turning unreachable rooms into something other than `INF`.** They must stay `INF`.
6. **`queue.shift()`**, which makes the BFS quadratic in JavaScript.
7. **For L3, assuming any shortest-path gate is fine.** The tie-break rule must be applied, and seeding gates out of order breaks it.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| example | The standard answer. |
| in place, returns nothing | Same row arrays, `undefined` return. |
| unreachable rooms stay `INF` | Mistake 5. |
| empty, no gates, only gates | Edge cases. |
| nearest of two gates | The minimum is taken. |
| 300 random grids vs per-gate BFS | Broad correctness. |
| 800 gates on 800 × 800 | Per-gate BFS is far too slow (mistake 1). |
| gate in every fourth cell | Many sources with short distances. |
| long winding corridor | 80,199 steps on a single path: no recursion, correct counting. |
| L3 example, gates point to themselves, walls null | The output format. |
| L3 ties | The row-then-column rule. |
| L3 unreachable, input unchanged, empty | Edge cases and read-only. |
| L3 random vs per-gate BFS with ties | Broad correctness, including tie-breaks. |

## How to test

```bash
cd practice/dsa
npm test -- 097
npx vitest 097                  # watch mode
npx vitest run 097 -t "L2"      # one level
npm run test:solution -- 097
```

## Follow-up questions to expect

- **"Moving through some rooms costs more (stairs, doors)."** Weighted edges: use Dijkstra with all gates in the priority queue at distance 0. If costs are only 0 or 1, use 0-1 BFS with a deque.
- **"Gates open and close during the day."** Adding a gate: run a BFS from the new gate, only updating rooms that get closer (an incremental update). Removing a gate is harder; recompute the area it served (the rooms whose `src` was that gate).
- **"Find the room that is farthest from every gate"** (where to put the next gate). It's the maximum of the distance grid after one multi-source BFS. Placing k gates optimally is NP-hard in general (the k-center problem), so in practice use a greedy approach.
- **"This is a city and the gates are stores. Millions of queries per second."** Precompute the nearest store per grid cell (or per H3 hexagon) offline and serve it from a key-value lookup. Recompute when stores change.
- **"Why is the first visit final?"** BFS processes cells in non-decreasing order of distance. Any later path to the same cell comes from a cell at the same or a greater distance, so it can't be shorter.
