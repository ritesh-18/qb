# 094 · Pacific Atlantic Water Flow

**Topic:** graphs (multi-source BFS/DFS) · **Asked at:** Google, Amazon, Meta, Microsoft, Salesforce

An island is a grid of heights. The Pacific Ocean touches the **top** and **left** edges, and the Atlantic touches the **bottom** and **right** edges. Rain on a cell flows to any neighbour (up, down, left, right) that is **equal or lower**. Find every cell from which rain can reach **both** oceans. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 094                  # your code
npm run test:solution -- 094     # the reference solution
```

---

## L1 · Cells that reach both oceans

```ts
export function pacificAtlantic(heights: number[][]): [number, number][];
```

- `heights` is a rectangle of numbers (they can be negative or large).
- Water on a cell can move to a neighbour whose height is **less than or equal to** the current cell's height. It can keep moving any number of steps.
- A cell on an edge touches that ocean directly. The top-right corner touches both oceans, so does the bottom-left.
- Return the `[row, col]` of every cell that can reach both oceans, in **row-major order** (sorted by row, then column).
- An empty grid returns `[]`.

```ts
pacificAtlantic([
  [1, 2, 2, 3, 5],
  [3, 2, 3, 4, 4],
  [2, 4, 5, 3, 1],
  [6, 7, 1, 4, 5],
  [5, 1, 1, 2, 4],
]);
// [[0,4], [1,3], [1,4], [2,2], [3,0], [3,1], [4,0]]
```

## L2 · Linear time on large grids

Same function, but a **500 × 500** grid must finish in well under 1.5 seconds. That includes a completely flat grid, where water from any cell can reach every other cell. Starting a search from every cell is O((rows × cols)²), which is far too slow there. You need O(rows × cols).

## L3 · Any set of oceans

```ts
export type Edge = 'top' | 'bottom' | 'left' | 'right';
export function drainsToAll(heights: number[][], oceans: Edge[][]): [number, number][];
```

- Each ocean is a list of one or more edges it touches. A cell counts if its water can reach **every** ocean. (Reaching an ocean means reaching **any** of its edges.)
- `pacificAtlantic(h)` is the same as `drainsToAll(h, [['top', 'left'], ['bottom', 'right']])`.
- Return the cells in row-major order.
- An empty `oceans` list, or an ocean with no edges, throws a `RangeError`.

```ts
drainsToAll([[1, 2, 1], [2, 3, 2], [1, 2, 1]], [['top'], ['bottom'], ['left'], ['right']]); // [[1, 1]]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
