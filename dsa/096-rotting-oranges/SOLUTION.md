# 096 · Rotting Oranges: Solution and analysis

## Why interviewers ask this

- **It is the cleanest test of multi-source BFS.** Many rotten oranges spread at the same time. If you run a BFS from each one separately, you get the wrong answer or a slow one. If you put all of them in the queue at minute 0, one BFS gives every cell's rot time. That's the idea being tested.
- **It checks that you know why BFS gives shortest times.** A FIFO queue processes cells in order of distance. Candidates who use DFS here get wrong answers, and the interviewer will ask why.
- **The pattern is everywhere in real systems.** How far a failure spreads through a network in k hops, how quickly news or a rumour spreads in a social graph, distance from the nearest store or hospital on a city grid, the "spread" mechanics in games, and fire spread in simulations.

**At SDE-2 level, they expect you to:** write the multi-source BFS directly, handle the three edge cases (no fresh oranges → 0, unreachable fresh orange → −1, empty grid), and explain why the simulation approach is too slow.

## The key idea

Treat "minute" as "BFS distance from the nearest rotten orange". Put **every** rotten orange in the queue with distance 0. Each time you pop a cell, any fresh neighbour that hasn't been reached gets distance + 1.

```text
 minute 0       minute 1       minute 2       minute 3       minute 4
 2 1 1          2 2 1          2 2 2          2 2 2          2 2 2
 1 1 0    →     2 1 0    →     2 2 0    →     2 2 0    →     2 2 0
 0 1 1          0 1 1          0 1 1          0 2 1          0 2 2
```

The answer is the largest distance over all fresh oranges, or −1 if any fresh orange was never reached.

A single multi-source BFS is the same as adding an imaginary "super source" connected to every rotten orange, and running a normal BFS from it.

## How to recognise this pattern

- **Several starting points spread at the same time**: fire, infection, signals, water, gates.
- The question asks for the **minimum time or distance**, in an **unweighted** grid or graph.
- "Distance to the nearest X" for every cell.

Same pattern: Walls and Gates (097), 01 Matrix (distance to the nearest 0), As Far from Land as Possible, Shortest Bridge (start from every cell of one island), Map of Highest Peak.

## Approaches

**1. Simulate minute by minute.** Each minute, scan the whole grid and rot every fresh orange next to a rotten one. Stop when nothing changes. O(T · R·C) where T is the number of minutes. T can be R + C (a corner start) or even R·C (a snake), so this becomes O((R·C)²).

**2. BFS from each rotten orange separately, keep the minimum per cell.** O(K · R·C) for K rotten oranges. Correct, but slow when there are many rotten oranges.

**3. Multi-source BFS (optimal).** O(R·C) time and space.

```text
queue = every rotten cell, time = 0
while queue:
  cell = pop
  for each neighbour n that is fresh and not yet timed:
    time[n] = time[cell] + 1; push n
answer = max time over fresh cells, or -1 if any fresh cell has no time
```

**How to talk through it:** "Simulating minute by minute rescans the grid every minute. The minute an orange rots is just its distance from the nearest rotten orange, and BFS computes distances in an unweighted grid. Since all rotten oranges start together, I'll seed the queue with all of them."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Total minutes, or −1 | Multi-source BFS into a `time` array (−1 = not reached). Don't touch the input. |
| L2 | Thousands of minutes, 1M cells | One pass of BFS, no per-minute rescans. `Int32Array` queue with a head index. |
| L3 | Per-cell times, optional diagonals | Return the `time` array as a grid. The direction list is the only thing that changes for diagonals. |

### Why a `time` array instead of changing the oranges to 2?

The input mustn't change, and the `time` array does three jobs: it's the visited set (`-1` = not visited), the answer for L3, and the source of the maximum for L1.

### Level-by-level BFS vs a distance array

Many solutions process the queue one "level" at a time and count minutes with a counter. That works, but has an off-by-one trap: you must not count a final level that rotted nothing. Storing a distance per cell avoids the trap and gives L3 for free.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
function bfsTimes(grid: number[][], diagonal: boolean) {
  const time = new Int32Array(rows * cols).fill(-1);
  const queue = new Int32Array(rows * cols);
  let head = 0, tail = 0;
  for (each cell with value 2) { time[idx] = 0; queue[tail++] = idx; }
  while (head < tail) {
    const cell = queue[head++];
    for (const [dr, dc] of dirs) {
      // in bounds, fresh (1) and not reached yet (-1)
      if (grid[nr][nc] === 1 && time[n] === -1) { time[n] = time[cell] + 1; queue[tail++] = n; }
    }
  }
  return { rows, cols, time };
}

export function orangesRotting(grid: number[][]): number {
  const { time } = bfsTimes(grid, false);
  let minutes = 0;
  for (each fresh cell) {
    if (time[idx] === -1) return -1;
    minutes = Math.max(minutes, time[idx]);
  }
  return minutes;
}
```

## Complexity

| Part | Time | Space |
| --- | --- | --- |
| `orangesRotting` | O(R·C) | O(R·C) |
| `rotTimeline` | O(R·C) (×2 neighbours with diagonals, still linear) | O(R·C) for the result |

## Common mistakes

1. **Running a separate BFS from each rotten orange and stopping at the first**, which gives a wrong answer when several spread at once.
2. **Using DFS.** DFS doesn't visit cells in order of distance, so the first time you reach a cell is not necessarily the earliest minute.
3. **Off-by-one in the level-counting version**: counting a final minute in which nothing rotted. A grid with no fresh oranges should return 0.
4. **Forgetting the −1 case**: a fresh orange walled off by empty cells.
5. **Simulating minute by minute with a full rescan**, which is quadratic on long chains.
6. **`queue.shift()` in JavaScript**, which is O(n) per call.
7. **Mutating the input** to mark rotten oranges when the caller still needs the grid.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| example | The classic answer of 4. |
| −1 cases | Unreachable oranges (mistake 4). |
| no fresh oranges, empty grid | Returns 0 (mistake 3). |
| rotten at both ends | Spreading is simultaneous (mistake 1). |
| input unchanged | Mistake 7. |
| 300 random grids vs simulation | Broad correctness against the slow but obvious reference. |
| 1000 × 1000 from one corner | 1,998 minutes: the simulation is far too slow (mistake 5). |
| snake | 125,249 minutes along a single path; long queues and no recursion. |
| unreachable corner in a big grid | −1 detection at scale. |
| L3 example timeline | Per-cell minutes. |
| L3 −1 for empty and unreachable | The meaning of −1 in the output. |
| L3 diagonals | The option changes only the neighbour list. |
| L3 random vs simulation (both modes) | Broad correctness. |

## How to test

```bash
cd practice/dsa
npm test -- 096
npx vitest 096                  # watch mode
npx vitest run 096 -t "L2"      # one level
npm run test:solution -- 096
```

## Follow-up questions to expect

- **"Some oranges take 2 minutes to rot."** Edges now have different weights, so plain BFS no longer gives the earliest time. Use Dijkstra, or 0-1 BFS if the weights are only 0 and 1.
- **"Walls block the spread, and some cells are immune for k minutes."** Add the state to the BFS (or use Dijkstra on time). For "immune until minute k", a cell's rot time is `max(arrival time, k)`, which is again a Dijkstra-style relaxation.
- **"Add a new rotten orange at minute t."** It becomes a new source with start time t. If sources start at different times, use a priority queue ordered by time.
- **"Which single empty cell should get an orange to maximise the time?"** Or "where should we put one rotten orange to rot everything fastest?". That's choosing a centre: BFS from each candidate is O((R·C)²); for a tree, there are linear-time centre algorithms.
- **"The grid is a social network."** The same BFS gives "how many hops until everyone hears the news". At scale, graph systems run BFS in rounds, where each round processes one level in parallel (the Pregel model used by Google and Apache Giraph).
