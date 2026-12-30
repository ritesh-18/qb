# 091 · Number of Islands

**Topic:** graphs (grid DFS/BFS) · **Asked at:** Amazon, Google, Microsoft, Uber, Flipkart, Swiggy

You get a map made of land and water cells. Count how many separate pieces of land (islands) there are. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 091                  # your code
npm run test:solution -- 091     # the reference solution
```

---

## L1 · Count the islands

```ts
export function numIslands(grid: number[][]): number;
```

- `grid` is a rectangle of rows. Each cell is `1` (land) or `0` (water).
- Two land cells belong to the same island if they touch **up, down, left or right**. Diagonal neighbours do **not** count.
- Return the number of islands.
- **Do not change `grid`.** The caller may still need it. (Many textbook answers overwrite land with `0`. Here that fails a test.)
- An empty grid (`[]`) or rows with no cells (`[[]]`) has 0 islands.

```ts
numIslands([
  [1, 1, 0, 0, 0],
  [1, 1, 0, 0, 0],
  [0, 0, 1, 0, 0],
  [0, 0, 0, 1, 1],
]); // 3

numIslands([
  [1, 0, 1],
  [0, 1, 0],
]); // 3  (diagonals don't join)
```

**Constraints:** up to 1,000 × 1,000 cells.

## L2 · Big maps without a stack overflow

Same function, but it must handle a **1,000 × 1,000** grid in well under 1.5 seconds, including:

- a grid that is entirely land (one island of 1,000,000 cells),
- a "snake" island that winds back and forth through every row, so a flood fill goes 500,000+ cells deep,
- a checkerboard with 500,000 one-cell islands.

A recursive flood fill crashes with `RangeError: Maximum call stack size exceeded` on these. Use an explicit stack or queue. The whole thing must be O(rows × cols) time.

## L3 · Islands appear one at a time (Number of Islands II)

```ts
export function numIslandsII(rows: number, cols: number, positions: [number, number][]): number[];
```

- Start with a `rows × cols` grid of water. Each `[r, c]` in `positions` turns that cell into land.
- After each addition, record how many islands exist. Return the list of counts (same length as `positions`).
- Adding a cell that is already land changes nothing (its count is the same as the previous one).
- A position outside the grid throws a `RangeError`.
- Rebuilding and recounting the whole grid after each addition is too slow: a 300 × 300 grid with 90,000 additions must finish in well under 1.5 seconds. Use union-find (also called disjoint set union).

```ts
numIslandsII(3, 3, [[0, 0], [0, 1], [1, 2], [2, 1], [1, 1]]); // [1, 1, 2, 3, 1]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
