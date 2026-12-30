# 093 · Max Area of Island

**Topic:** graphs (grid DFS/BFS) · **Asked at:** Amazon, Google, Meta, DoorDash, Goldman Sachs

A map is made of land (`1`) and water (`0`) cells. An island is a group of land cells joined up, down, left or right. Return the size of the **largest** island. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 093                  # your code
npm run test:solution -- 093     # the reference solution
```

---

## L1 · Largest island

```ts
export function maxAreaOfIsland(grid: number[][]): number;
```

- `grid` is a rectangle. Each cell is `1` (land) or `0` (water).
- The area of an island is the number of cells in it. Diagonal cells are **not** connected.
- Return the largest area, or `0` if there is no land (including `[]` and `[[]]`).
- **Don't change `grid`.**

```ts
maxAreaOfIsland([
  [1, 1, 0, 0],
  [1, 0, 0, 1],
  [0, 0, 1, 1],
]); // 3  (the top-left island and the bottom-right island both have 3 cells)

maxAreaOfIsland([[0, 0]]); // 0
```

## L2 · Big maps without a stack overflow

Same function, but it must handle **1,000 × 1,000** grids in well under 1.5 seconds, including one island of a million cells and a snake-shaped island that winds through every row. A recursive flood fill crashes on these. Use an explicit stack or queue and keep it O(rows × cols).

## L3 · Flip at most one water cell (Making a Large Island)

```ts
export function largestIslandWithOneFlip(grid: number[][]): number;
```

- You may turn **at most one** `0` into a `1`. Return the largest island area you can end up with.
- Flipping nothing is allowed, so an all-land grid returns its full size. An all-water grid (with at least one cell) returns `1`. An empty grid returns `0`.
- Don't change `grid`.
- Must be O(rows × cols): trying every flip and recounting is far too slow on a 700 × 700 grid.

```ts
largestIslandWithOneFlip([[1, 0], [0, 1]]);          // 3
largestIslandWithOneFlip([[1, 1, 0, 1, 1]]);         // 5
largestIslandWithOneFlip([[1, 1, 1], [1, 0, 1], [0, 0, 0]]); // 6, not 16: it's one island touching from three sides
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
