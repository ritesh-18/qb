# 026 · Largest Rectangle in Histogram: Solution and analysis

## Why interviewers ask this

- **It's the hardest standard monotonic-stack problem.** Daily Temperatures (question 024) needs only the next greater element. Here every bar needs **both** its nearest shorter bar on the left and on the right, and the stack gives you both at the moment a bar is popped. Seeing that is the real test.
- **It separates people who memorised the code from people who understand it.** Interviewers often ask "what does the stack contain at this point?" or "why the sentinel?".
- **It's a building block.** The L3 grid problem, "count submatrices of 1s", and "maximum score of a good subarray" all reduce to it. It also appears in image processing (finding the largest empty region on a page for layout) and in packing problems.

**At SDE-2 level, they expect you to:** give the O(n²) solution fast, reach the O(n) stack solution (possibly with a hint about "nearest shorter bar"), explain why each bar's rectangle is computed when it's popped, and know that L3 reduces to L1.

## The key idea

The best rectangle has the height of some bar `i`, and extends left and right as far as the bars are at least that tall. So for each bar you need:

- `left[i]`: the index of the nearest shorter bar on the left (or -1)
- `right[i]`: the index of the nearest shorter bar on the right (or n)

Then the rectangle for bar `i` has area `heights[i] * (right[i] - left[i] - 1)`.

A stack of indices with **increasing** heights gives both at once. When bar `i` arrives and is shorter than or equal to the top, the top bar has found its right boundary (`i`). Its left boundary is the bar just below it on the stack, because everything between them was taller and already popped.

```
 heights: 2 1 5 6 2 3  (then a sentinel 0)
 i=0 h=2   stack: [0]
 i=1 h=1   pop 0 (h=2): left=-1, right=1 → 2*1 = 2        stack: [1]
 i=2 h=5   stack: [1,2]
 i=3 h=6   stack: [1,2,3]
 i=4 h=2   pop 3 (h=6): left=2, right=4 → 6*1 = 6
           pop 2 (h=5): left=1, right=4 → 5*2 = 10  best    stack: [1,4]
 i=5 h=3   stack: [1,4,5]
 i=6 h=0   pop 5 (h=3): left=4 → 3*1 = 3
           pop 4 (h=2): left=1 → 2*4 = 8
           pop 1 (h=1): left=-1 → 1*6 = 6
 answer: 10
```

## How to recognise this pattern

- "For each element, how far can it extend while it stays the minimum (or maximum)?"
- An answer of the form `value[i] * span(i)`.
- A brute force that extends left and right from every element until a smaller one.

Other problems: 85 Maximal Rectangle (L3), 907 Sum of Subarray Minimums, 1793 Maximum Score of a Good Subarray, 42 Trapping Rain Water, and 1504 Count Submatrices With All Ones.

## Approaches

**1. Brute force: every pair of edges.** O(n³) if you recompute the minimum, O(n²) if you track it as you extend.

```
for l in 0..n-1:
  min = inf
  for r in l..n-1:
    min = min(min, h[r]); best = max(best, min * (r - l + 1))
```

**2. Divide and conquer.** The shortest bar splits the problem: the best rectangle either uses the shortest bar across the whole range, or lies entirely left or right of it. O(n log n) on average, O(n²) on sorted input, unless you use a segment tree for range-minimum queries.

**3. Two passes for `left` and `right`, then one pass for areas.** O(n). Easy to explain, three loops.

**4. Optimal: one stack pass with a sentinel.** O(n) time, O(n) space. This is the reference solution.

```
for i in 0..n (h = 0 when i == n):
  while stack not empty and h[stack.top] >= h:
    height = h[stack.pop()]
    left = stack.top or -1
    best = max(best, height * (i - left - 1))
  stack.push(i)
```

**How to talk through it:** "The answer's height is one of the bars. For each bar I need how far it extends, which is the nearest shorter bar on each side. A stack of increasing heights gives me the right boundary when a bar is popped, and the left boundary is whatever is below it."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Correct area | Any approach. |
| L2 | O(n) on 200k bars | Increasing stack of indices, a 0-height sentinel at the end, and `>=` when popping. |
| L3 | 2D grid | Build a histogram per row (consecutive 1s above each cell), and run L2 on it. |

### Why the sentinel?

Without it, bars still on the stack at the end never get their areas computed. You'd need a second loop that pops them with `right = n`. Pretending there's a bar of height 0 at position `n` pops everything with the same code.

### `>=` or `>` when popping?

Both give the right answer. With `>=`, equal bars pop each other, and the first of them gets a too-small width. But the last equal bar (popped later) gets the full width, so the maximum is still right. With `>`, equal bars stay together. Interviewers sometimes ask this, and the honest answer is "both work, and here's why".

### How L3 reduces to L1

```
 grid                heights after each row
 1 0 1 0 0           1 0 1 0 0   → largest 1
 1 0 1 1 1           2 0 2 1 1   → largest 3
 1 1 1 1 1           3 1 3 2 2   → largest 6
 1 0 0 1 0           4 0 0 3 0   → largest 4
```

Any all-ones rectangle has a bottom row. In that row's histogram, the rectangle fits under the bars, so the histogram's answer is at least its area. So the best over all rows is the answer.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function largestRectangleArea(heights: number[]): number {
  const n = heights.length;
  const stack: number[] = [];
  let best = 0;
  for (let i = 0; i <= n; i++) {
    const h = i === n ? 0 : heights[i]!;
    while (stack.length > 0 && heights[stack[stack.length - 1]!]! >= h) {
      const height = heights[stack.pop()!]!;
      const left = stack.length === 0 ? -1 : stack[stack.length - 1]!;
      best = Math.max(best, height * (i - left - 1));
    }
    stack.push(i);
  }
  return best;
}

// L3
for (const row of grid) {
  for (let c = 0; c < cols; c++) heights[c] = row[c] === 1 ? heights[c]! + 1 : 0;
  best = Math.max(best, largestRectangleArea(heights));
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `largestRectangleArea` | O(n): each index pushed and popped once | O(n) |
| `maximalRectangle` | O(rows × cols) | O(cols) |

## Common mistakes

1. **Width off by one.** The width is `i - left - 1`, not `i - left`. Bars `left` and `i` are both shorter, so they're excluded.
2. **Using the popped index as the left edge.** The left edge comes from the element **below** it, because the bars in between were taller and were popped earlier.
3. **Forgetting the bars left on the stack** at the end (no sentinel, no cleanup loop). `[1, 2, 3, 4, 5]` then returns 0.
4. **Pushing heights instead of indices.** You need positions for the width.
5. **`Math.max(...heights)`** on a big array, which throws "Maximum call stack size exceeded" in JavaScript.
6. **In L3, not resetting the height to 0** when a cell is 0. The bars must be **consecutive** ones.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| standard examples | The README walk-through. |
| empty, one bar, zeros | Edge cases and zero-height bars. |
| equal, increasing, decreasing | Increasing input exposes mistake 3, equal input the `>=` choice. |
| 400 random histograms vs brute force | The O(n²) reference checks every boundary case. |
| 200,000 equal, increasing and random bars | All make the brute force quadratic. |
| very tall bars | Areas beyond 2³¹ must not overflow. |
| grid standard example | The README L3 example. |
| empty, all-zero, all-one grids | Edge cases. |
| ragged grid | The `RangeError` contract. |
| 200 random grids vs a prefix-sum brute force | An independent check of the row-by-row reduction (mistake 6). |
| 400 × 400 grid | L3 must be O(rows × cols). |

## How to test

```bash
cd practice/dsa
npm test -- 026
npx vitest 026                  # watch mode
npx vitest run 026 -t "L2"      # one level
npm run test:solution -- 026
```

## Follow-up questions to expect

- **"Largest square of 1s instead of rectangle?"** That's simpler dynamic programming: `dp[r][c] = 1 + min(top, left, top-left)` when the cell is 1. O(rows × cols).
- **"Count all submatrices of 1s."** Use the same row histograms. For each row, a monotonic stack counts rectangles ending at each column in O(cols). LeetCode 1504.
- **"Sum of the minimums of all subarrays."** Same left and right boundaries: bar `i` is the minimum of `(i - left) * (right - i)` subarrays. Be careful with equal values: use strict on one side and non-strict on the other so each subarray is counted once. LeetCode 907.
- **"The histogram is a stream and you need the answer after each bar."** You can't finalise areas until a shorter bar arrives, so keep the stack and, for the current answer, also compute the areas of bars still on the stack as if the stream ended now. That's O(stack size) per query, or keep it lazy and only compute on request.
- **"Why not a segment tree?"** Divide and conquer with a range-minimum segment tree gives O(n log n). It's a fine answer if you forget the stack trick, and it's more flexible if heights change (point updates).
