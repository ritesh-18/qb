# 020 · Max Consecutive Ones III

**Topic:** sliding window · **Asked at:** Meta, Google, Amazon, Microsoft

An array holds only 0s and 1s. You may flip at most `k` zeros into ones. What's the longest run of consecutive ones you can make? Rephrased: find the longest window that contains at most `k` zeros. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 020                  # your code
npm run test:solution -- 020     # the reference solution
```

---

## L1 · The longest run

```ts
export function longestOnes(nums: number[], k: number): number;
```

- `nums` contains only `0` and `1` (possibly empty).
- Return the length of the longest contiguous subarray of ones you can get after flipping at most `k` zeros.
- `k` must be a non-negative integer, or throw a `RangeError`.

```ts
longestOnes([1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 0], 2);                         // 6
longestOnes([0, 0, 1, 1, 0, 0, 1, 1, 1, 0, 1, 1, 0, 0, 0, 1, 1, 1, 1], 3); // 10
longestOnes([0, 0, 0], 0);                                                 // 0
```

## L2 · One pass, O(1) extra space

- `longestOnes` must run in **O(n)** time with **O(1)** extra space: no prefix-sum arrays, no lists of zero positions.
- The tests use 200,000 elements. Trying every start is O(n²) and won't finish.

## L3 · Which zeros to flip, and an endless stream

```ts
export function bestFlips(nums: number[], k: number): number[];

export class OnesStream {
  constructor(k: number);   // RangeError unless k is a non-negative integer
  push(bit: number): number; // RangeError unless bit is 0 or 1; returns the best answer so far
}
```

- `bestFlips(nums, k)` returns the indices of the zeros to flip, in ascending order. Use the **leftmost** window of maximum length, and flip every zero inside it (there are at most `k`). If that window has no zeros, return `[]`. Same `RangeError` rule for `k`.
- `OnesStream` receives bits one at a time from a stream too large to store. After each `push`, return the answer to `longestOnes` for all bits seen so far.
  - Memory must be **O(k)**, however many bits arrive. Hint: you only need to remember the positions of the last `k + 1` zeros.
  - `push` must be O(1).

```ts
bestFlips([1, 0, 1, 1, 0, 1, 0], 1); // [1]     (window [1, 0, 1, 1] at index 0; [1, 1, 0, 1] at index 2 ties but is further right)
bestFlips([1, 1, 0, 0, 1], 2);       // [2, 3]

const s = new OnesStream(1);
s.push(1); // 1
s.push(0); // 2
s.push(0); // 2
s.push(1); // 2
s.push(1); // 3   (the last three bits 0, 1, 1, with the zero flipped)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
