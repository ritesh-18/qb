# 026 · Largest Rectangle in Histogram

**Pattern:** monotonic stack · **Asked at:** Google, Amazon, Microsoft, Adobe

A histogram has bars of width 1 and the given heights. Find the area of the largest rectangle that fits entirely inside it. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 026                  # your code
npm run test:solution -- 026     # the reference solution
```

---

## L1 · Largest rectangle

```ts
export function largestRectangleArea(heights: number[]): number;
```

- `heights[i]` is a non-negative integer, the height of bar `i`. Bars are adjacent, each 1 wide.
- A rectangle spans a contiguous range of bars `[l, r]`. Its height can be at most the shortest bar in that range, so its area is `min(heights[l..r]) * (r - l + 1)`.
- Return the largest such area. An empty histogram returns `0`.

```ts
largestRectangleArea([2, 1, 5, 6, 2, 3]); // 10  (bars 5 and 6, height 5, width 2)
largestRectangleArea([2, 4]);             // 4
largestRectangleArea([4, 4, 4, 4]);       // 16
```

```
          ▇
        ▇ ▇
        ▇ ▇     ▇
        ▇ ▇ ▇ ▇
    ▇   ▇ ▇ ▇ ▇
    ▇ ▇ ▇ ▇ ▇ ▇
    2 1 5 6 2 3      the 5 and 6 bars give 5 x 2 = 10
```

## L2 · O(n)

- Must run in **O(n) time**. The tests use 200,000 bars (all equal, strictly increasing, and random), where "try every left edge and extend right" is O(n²).
- Heights can be up to `1e9`, and areas are well within `Number.MAX_SAFE_INTEGER` for these sizes.
- Hint: for each bar, find the first shorter bar on its left and on its right.

## L3 · Largest rectangle of 1s in a grid

```ts
export function maximalRectangle(grid: number[][]): number;
```

- `grid` is a 2D array of `0` and `1`. Return the area of the largest axis-aligned rectangle containing only `1`s.
- An empty grid (`[]`) returns `0`. If the rows have different lengths, throw a `RangeError`.
- Must run in **O(rows × cols)**. The tests use a 400 × 400 grid.
- Hint: treat each row as the floor of a histogram.

```ts
maximalRectangle([
  [1, 0, 1, 0, 0],
  [1, 0, 1, 1, 1],
  [1, 1, 1, 1, 1],
  [1, 0, 0, 1, 0],
]); // 6
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
