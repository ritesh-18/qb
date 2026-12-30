# 013 · Container With Most Water

**Topic:** two pointers, greedy proof · **Asked at:** Amazon, Google, Meta, Goldman Sachs, Flipkart

You get the heights of vertical lines standing at positions 0, 1, 2, ... Pick two lines. Together with the x-axis they form a container, and the water it holds is `min(height of the two) × distance between them`. Find the most water any pair can hold. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 013                  # your code
npm run test:solution -- 013     # the reference solution
```

---

## L1 · The largest area

```ts
export function maxArea(heights: number[]): number;
```

- `heights[i]` is a non-negative integer: the height of the line at x = i.
- The area for lines `i < j` is `Math.min(heights[i], heights[j]) * (j - i)`. The lines in between don't matter (they don't block anything).
- Return the largest area. With fewer than 2 lines, return `0`.

```ts
maxArea([1, 8, 6, 2, 5, 4, 8, 3, 7]); // 49  (lines 1 and 8: min(8, 7) × 7)
maxArea([1, 1]);                      // 1
maxArea([5]);                         // 0
```

## L2 · O(n) time, O(1) extra space

- `maxArea` must run in **O(n)** time and **O(1)** extra space: one pass with two pointers.
- The tests use 200,000 lines with several shapes (random, increasing, all equal). Checking every pair is O(n²), about 20 billion pairs, and won't finish.

## L3 · Report the pair, and uneven spacing

```ts
export function maxAreaPair(heights: number[]): [number, number] | null;
export function maxAreaPositioned(xs: number[], heights: number[]): number;
```

- `maxAreaPair(heights)` returns the indices `[i, j]` with `i < j` of a pair that achieves the maximum area. If several pairs tie, any of them is accepted. Return `null` if there are fewer than 2 lines. O(n).
- `maxAreaPositioned(xs, heights)`: the lines are no longer evenly spaced. Line `i` stands at x-coordinate `xs[i]`, and the width of a container is `xs[j] - xs[i]`.
  - `xs` must be strictly increasing and the same length as `heights`, or throw a `RangeError`.
  - With fewer than 2 lines, return `0`. Must still be O(n). (Think about why the two-pointer argument still works.)

```ts
maxAreaPair([1, 8, 6, 2, 5, 4, 8, 3, 7]);           // [1, 8]
maxAreaPositioned([0, 1, 10], [5, 5, 1]);           // 10  (lines 0 and 2: min(5, 1) × 10, or lines 0 and 1: 5 × 1 = 5)
maxAreaPositioned([0, 1, 10], [5, 5, 5]);           // 50
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
