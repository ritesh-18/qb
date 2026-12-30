# 133 · Jump Game II

**Topic:** greedy (BFS in layers) · **Asked at:** Amazon, Google, Microsoft, Bloomberg, PhonePe

You stand on index 0 of an array. Each value is the **largest** number of steps you may jump forward from that index (shorter jumps are fine). Find the **fewest jumps** needed to reach the last index. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 133                  # your code
npm run test:solution -- 133     # the reference solution
```

**Input:** `nums`, an array of non-negative integers.
**Output:** a number (L1, L2) or a list of indices (L3).
**Constraints:** `0 <= nums.length <= 200,000`, `0 <= nums[i] <= 10^9`. An empty array is invalid input.

---

## L1 · Fewest jumps

```ts
export function minJumps(nums: number[]): number;
```

- Return the minimum number of jumps from index 0 to index `nums.length - 1`.
- A single-element array needs `0` jumps.
- Unlike the LeetCode version, the end is **not** guaranteed to be reachable. If it isn't, return `-1`.
- Empty input throws a `RangeError`.

```ts
minJumps([2, 3, 1, 1, 4]); // 2   (0 → 1 → 4)
minJumps([2, 3, 0, 1, 4]); // 2
minJumps([1, 0, 2]);       // -1  (stuck on index 1)
minJumps([0]);             // 0
```

## L2 · Linear time

- `minJumps` must run in **O(n) time and O(1) extra space**.
- Values can be huge. A DP that tries every jump length from every index, or that compares every pair of indices, is O(n²) or worse. The tests use 200,000 elements and must finish well under 1.5 seconds.

## L3 · Show the path

```ts
export function jumpPath(nums: number[]): number[] | null;
```

- Return the list of indices you stand on, starting with `0` and ending with `nums.length - 1`, using the minimum number of jumps. Its length is `minJumps(nums) + 1`.
- Each step must be legal: from `p[k]` to `p[k+1]` you move forward by at least 1 and at most `nums[p[k]]`.
- If several shortest paths exist, any one of them is accepted.
- If the end is unreachable, return `null`. A single element returns `[0]`. Empty input throws a `RangeError`.
- Must run in O(n) time.

```ts
jumpPath([2, 3, 1, 1, 4]); // [0, 1, 4]
jumpPath([1, 0, 2]);       // null
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
