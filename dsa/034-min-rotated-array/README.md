# 034 · Find Minimum in Rotated Sorted Array

**Topic:** binary search · **Asked at:** Amazon, Microsoft, Meta, Bloomberg, Walmart

A sorted array was rotated: some prefix was cut off and moved to the end. Find the smallest value in O(log n). Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 034                # your code
npm run test:solution -- 034   # the reference solution
```

---

## L1 · Find the minimum

The array was sorted in ascending order with **no duplicates**, then rotated between 0 and n − 1 times. For example `[0, 1, 2, 4, 5, 6, 7]` rotated 4 times is `[4, 5, 6, 7, 0, 1, 2]`. (Rotated 0 times, it's still sorted.)

```ts
findMin([3, 4, 5, 1, 2]);         // 1
findMin([4, 5, 6, 7, 0, 1, 2]);   // 0
findMin([11, 13, 15, 17]);        // 11  (not rotated)
```

```ts
export function findMin(nums: number[]): number;
```

- `nums` has at most 200,000 elements. Values are integers in the range ±10^9.
- If `nums` is empty, throw a `RangeError`.
- Don't modify `nums`.

## L2 · O(log n), and how far it was rotated

- `findMin` must run in **O(log n)**. The tests call it 100,000 times on an array of 200,000 elements, in under 1.5 s. A linear scan would do about 10^10 comparisons.
- Add `findRotationCount`, which returns **the index of the minimum**. That equals the number of times the sorted array was rotated **to the right** (each right rotation moves the last element to the front).

```ts
export function findRotationCount(nums: number[]): number;

findRotationCount([4, 5, 6, 7, 0, 1, 2]);  // 4
findRotationCount([1, 2, 3]);              // 0
```

- It throws a `RangeError` on an empty array and must also be O(log n).

## L3 · Duplicates allowed

Now the original sorted array **may contain duplicates**.

```ts
export function findMinWithDuplicates(nums: number[]): number;

findMinWithDuplicates([2, 2, 2, 0, 1]);    // 0
findMinWithDuplicates([1, 3, 3]);          // 1
findMinWithDuplicates([3, 1, 3]);          // 1
findMinWithDuplicates([10, 1, 10, 10, 10]); // 1
```

- Throw a `RangeError` on an empty array.
- Average O(log n). In the worst case (almost all values equal) O(n) is unavoidable, and that's accepted. Be ready to explain why.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
