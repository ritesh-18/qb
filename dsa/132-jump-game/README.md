# 132 · Jump Game

**Topic:** greedy · **Asked at:** Amazon, Microsoft, Adobe, Goldman Sachs, Uber

You stand on index 0 of an array. Each value says the **largest** number of steps you may jump forward from that spot (you may jump fewer). Decide whether you can reach the last index. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 132                  # your code
npm run test:solution -- 132     # the reference solution
```

**Input:** `nums`, an array of non-negative integers.
**Output:** a boolean (L1, L3) or an index (L2).
**Constraints:** `0 <= nums.length <= 200,000`, `0 <= nums[i] <= 10^9`. An empty array is invalid input.

---

## L1 · Can you reach the end?

```ts
export function canJump(nums: number[]): boolean;
```

- Return `true` if some sequence of jumps from index 0 lands on index `nums.length - 1`.
- A single-element array is already at the end: return `true`.
- Empty input throws a `RangeError`.

```ts
canJump([2, 3, 1, 1, 4]); // true   (0 → 1 → 4)
canJump([3, 2, 1, 0, 4]); // false  (every path gets stuck on index 3)
canJump([0]);             // true
```

## L2 · One pass, constant space, and how far you can get

```ts
export function furthestReach(nums: number[]): number;
```

- Return the largest index you can stand on, starting from index 0. Never return more than `nums.length - 1`.
- Empty input throws a `RangeError`.
- Both `canJump` and `furthestReach` must run in **O(n) time and O(1) extra space**. Values can be as large as 10^9, so a solution that loops over every step of every jump is too slow. The tests use 200,000 elements.

```ts
furthestReach([3, 2, 1, 0, 4]); // 3
furthestReach([1, 0, 9]);       // 1
furthestReach([5, 0, 0]);       // 2  (capped at the last index)
```

## L3 · Jump Game III: forwards or backwards

```ts
export function canReachZero(arr: number[], start: number): boolean;
```

A different rule set. You start at index `start`. From index `i` you may jump to exactly `i + arr[i]` or exactly `i - arr[i]`, as long as you stay inside the array. Return `true` if you can reach **any** index whose value is 0.

- `start` must be an integer index inside the array, otherwise throw a `RangeError` (this covers the empty array too).
- Must run in O(n) time. Watch out for cycles: you can bounce between the same indices forever.

```ts
canReachZero([4, 2, 3, 0, 3, 1, 2], 5); // true   (5 → 4 → 1 → 3)
canReachZero([3, 0, 2, 1, 2], 2);       // false
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
