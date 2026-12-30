# 131 · Maximum Subarray (Kadane)

**Topic:** greedy / dynamic programming · **Asked at:** Amazon, Microsoft, Google, LinkedIn, Flipkart, and many phone screens

You get an array of integers, some of which may be negative. Find the contiguous, non-empty slice of the array whose elements add up to the largest total. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 131                  # your code
npm run test:solution -- 131     # the reference solution
```

**Input:** `nums`, an array of integers. Values fit in a normal JavaScript number, and every sum you compute stays a safe integer.
**Output:** a number (L1, L3) or an object (L2).
**Constraints:** `0 <= nums.length <= 200,000`. An empty array is invalid input.

---

## L1 · The largest sum

```ts
export function maxSubarray(nums: number[]): number;
```

Return the largest sum of any contiguous, non-empty subarray.

- If `nums` is empty, throw a `RangeError`. There's no non-empty subarray to choose.
- If every number is negative, the answer is the largest single element (you must pick at least one).

```ts
maxSubarray([-2, 1, -3, 4, -1, 2, 1, -5, 4]); // 6   (the slice [4, -1, 2, 1])
maxSubarray([5, 4, -1, 7, 8]);                // 23  (the whole array)
maxSubarray([-3, -1, -2]);                    // -1  (just [-1])
```

## L2 · Linear time, and say where the slice is

```ts
export function maxSubarrayRange(nums: number[]): { sum: number; start: number; end: number };
```

- Return the best sum together with the inclusive indices `start` and `end` of a subarray that achieves it.
- **Tie-break rule:** if several subarrays share the best sum, return the one with the smallest `start`. If there's still a tie, return the one with the smallest `end`.
- Empty input throws a `RangeError`.
- **Must run in O(n) time and O(1) extra space.** The tests run it on 200,000 elements. An O(n²) "try every start" loop will time out.

```ts
maxSubarrayRange([-2, 1, -3, 4, -1, 2, 1, -5, 4]); // { sum: 6, start: 3, end: 6 }
maxSubarrayRange([0, 0, 3]);                       // { sum: 3, start: 0, end: 2 }  (earliest start wins)
```

## L3 · The array is circular

```ts
export function maxCircularSubarray(nums: number[]): number;
```

Now the array wraps around: after the last element comes the first one again. A subarray may wrap, but it may use each position **at most once**, so its length is between 1 and `nums.length`.

- Return the largest sum of such a subarray. Empty input throws a `RangeError`.
- Must run in O(n) time.

```ts
maxCircularSubarray([5, -3, 5]);    // 10  (5 at the end, wrapping to 5 at the start)
maxCircularSubarray([1, -2, 3, -2]); // 3
maxCircularSubarray([-3, -2, -3]);   // -2  (careful: the "empty" answer is not allowed)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
