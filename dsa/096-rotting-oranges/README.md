# 096 · Rotting Oranges

**Topic:** graphs (multi-source BFS) · **Asked at:** Amazon, Microsoft, Google, Flipkart, Walmart

A grid holds empty cells, fresh oranges and rotten oranges. Every minute, each rotten orange makes the fresh oranges next to it (up, down, left, right) rotten. How many minutes until no fresh orange is left? Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 096                  # your code
npm run test:solution -- 096     # the reference solution
```

---

## L1 · Minutes until every orange is rotten

```ts
export function orangesRotting(grid: number[][]): number;
```

- Each cell is `0` (empty), `1` (fresh orange) or `2` (rotten orange).
- All rotten oranges spread **at the same time**. A fresh orange that turns rotten in minute `t` starts spreading in minute `t + 1`.
- Return the number of minutes until there are no fresh oranges.
- Return `-1` if some fresh orange can never rot (no rotten orange can reach it).
- Return `0` if there are no fresh oranges at the start (including an empty grid).
- **Don't change `grid`.**

```ts
orangesRotting([
  [2, 1, 1],
  [1, 1, 0],
  [0, 1, 1],
]); // 4

orangesRotting([[2, 1, 1, 1, 2]]); // 2  (both ends spread at once)
orangesRotting([[1]]);             // -1
```

## L2 · Linear time, even when rotting takes thousands of minutes

Same function, but it must handle a **1,000 × 1,000** grid of fresh oranges with a single rotten one in a corner (1,998 minutes) in well under 1.5 seconds, and a snake-shaped line of oranges that takes over 100,000 minutes. Simulating minute by minute and scanning the whole grid each minute is O(minutes × rows × cols), which is far too slow. You need O(rows × cols).

## L3 · When does each cell rot?

```ts
export interface RotOptions { diagonal?: boolean }
export function rotTimeline(grid: number[][], options?: RotOptions): number[][];
```

- Return a grid of the same shape. Each cell holds the minute that cell becomes rotten: `0` for oranges that start rotten, `-1` for empty cells and for fresh oranges that never rot.
- With `{ diagonal: true }`, rot also spreads to the four diagonal neighbours. The default is `false`.
- Don't change `grid`. An empty grid returns `[]`.

```ts
rotTimeline([[2, 1, 1], [1, 1, 0], [0, 1, 1]]);
// [[0, 1, 2],
//  [1, 2, -1],
//  [-1, 3, 4]]

rotTimeline([[2, 0], [0, 1]], { diagonal: true }); // [[0, -1], [-1, 1]]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
