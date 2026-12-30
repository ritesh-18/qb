# 014 · Trapping Rain Water

**Topic:** two pointers, prefix maxima, heaps · **Asked at:** Amazon, Google, Goldman Sachs, Microsoft, Uber

Bars of width 1 stand side by side. Rain falls and water collects in the dips between taller bars. Compute how much water stays trapped. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 014                  # your code
npm run test:solution -- 014     # the reference solution
```

---

## L1 · Total trapped water

```ts
export function trap(heights: number[]): number;
```

- `heights[i]` is a non-negative integer: the height of the bar at position i. Each bar is 1 unit wide.
- Water above bar `i` rises to `min(tallest bar to its left, tallest bar to its right)`, including bar i itself on both sides. Anything above `heights[i]` up to that level is water.
- Water spills off both ends: there are no walls outside the array.
- Return the total units of water. An empty array, or fewer than 3 bars, holds `0`.

```ts
trap([0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]); // 6
trap([4, 2, 0, 3, 2, 5]);                   // 9
trap([3, 2, 1]);                            // 0  (water runs off the right side)
```

## L2 · O(n) time, O(1) extra space

- `trap` must run in **O(n)** time and **O(1)** extra space. No `leftMax[]` / `rightMax[]` arrays: use two pointers that move towards each other.
- The tests use 200,000 bars. Scanning left and right from every bar is O(n²) and won't finish.

## L3 · Water on a 2D height map

```ts
export function trapRainWater2D(grid: number[][]): number;
```

- `grid[r][c]` is the height of the block at row r, column c (non-negative integers). Water can flow to any of the 4 neighbours (up, down, left, right), and it drains off the outer edge of the grid.
- Return the total units of water trapped.
- An empty grid (`[]`), or one with empty rows (`[[]]`), holds `0`. If the rows have different lengths, throw a `RangeError`.
- The tests use grids up to 300 × 300, so aim for O(R·C·log(R·C)). You'll need a priority queue; write your own min-heap (there isn't one built into JavaScript).

```ts
trapRainWater2D([
  [1, 4, 3, 1, 3, 2],
  [3, 2, 1, 3, 2, 4],
  [2, 3, 3, 2, 3, 1],
]); // 4
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
