# 019 · Sliding Window Maximum

**Topic:** sliding window, monotonic deque · **Asked at:** Amazon, Google, Microsoft, Citadel, Zomato

A window of size `k` slides across an array one step at a time. Report the largest value in the window at every position. The naive answer rescans each window; the expected answer keeps a **monotonic deque** (a double-ended queue whose values are always in decreasing order) so each step is O(1) on average. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 019                  # your code
npm run test:solution -- 019     # the reference solution
```

---

## L1 · Maximum of every window

```ts
export function maxSlidingWindow(nums: number[], k: number): number[];
```

- Return an array of length `nums.length - k + 1`, where element `i` is `Math.max(...nums.slice(i, i + k))`.
- `k` must be a positive integer, or throw a `RangeError`.
- If `k > nums.length` (including an empty `nums`), return `[]`.
- Values can be negative, and can repeat.

```ts
maxSlidingWindow([1, 3, -1, -3, 5, 3, 6, 7], 3); // [3, 3, 5, 5, 6, 7]
maxSlidingWindow([4], 1);                        // [4]
maxSlidingWindow([1, 2], 3);                     // []
```

## L2 · O(n)

- `maxSlidingWindow` must run in **O(n)** time, independent of `k`.
- The tests use 200,000 numbers with `k = 100,000`. Rescanning each window is O(n·k), about 10 billion steps.
- Don't use `Array.prototype.shift()` on a large array in a loop: it's O(n) per call in most engines. Keep a head index instead.

## L3 · A streaming window, and "max − min ≤ limit"

```ts
export class SlidingWindowMax {
  constructor(k: number);        // RangeError unless k is a positive integer
  push(x: number): number;       // add x, return the max of the last min(k, count) values
  max(): number | undefined;     // the current max, or undefined before the first push
}

export function longestSubarrayWithinLimit(nums: number[], limit: number): number;
```

- `SlidingWindowMax` sees values one at a time and never gets the whole array. `push` is **amortised O(1)**, and memory is O(k), however many values are pushed. Before `k` values have arrived, the window is everything pushed so far.
- `longestSubarrayWithinLimit(nums, limit)` returns the length of the longest contiguous subarray where `max − min ≤ limit`. `limit` is a non-negative number, or throw a `RangeError`. An empty array gives `0`. O(n): use two monotonic deques, one for the max and one for the min.

```ts
const w = new SlidingWindowMax(2);
w.push(1); // 1
w.push(3); // 3
w.push(2); // 3   (window [3, 2])
w.push(1); // 2   (window [2, 1])

longestSubarrayWithinLimit([8, 2, 4, 7], 4);             // 2  ([2, 4] or [4, 7])
longestSubarrayWithinLimit([10, 1, 2, 4, 7, 2], 5);      // 4  ([2, 4, 7, 2])
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
