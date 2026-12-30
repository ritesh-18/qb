# 031 · Binary Search

**Topic:** binary search · **Asked at:** almost every phone screen (Google, Amazon, Microsoft, Flipkart), usually as a warm-up or inside a bigger problem

Given a sorted array and a target, find where the target is, without looking at every element. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 031                # your code
npm run test:solution -- 031   # the reference solution
```

---

## L1 · Find the target

```ts
binarySearch([-4, -1, 0, 3, 5, 9, 12], 9);  // 5
binarySearch([-4, -1, 0, 3, 5, 9, 12], 2);  // -1
binarySearch([], 7);                        // -1
```

```ts
export function binarySearch(nums: number[], target: number): number;
```

- `nums` is sorted in ascending order and has **no duplicates**. It may be empty.
- Return the index of `target`, or `-1` if it isn't there.
- Values are integers in the range ±10^9.
- Don't modify `nums`.

## L2 · O(log n), and the insert position

- `binarySearch` must run in **O(log n)**. The tests build an array of 200,000 numbers and run 200,000 searches in under 1.5 s. A linear scan does about 2 × 10^10 comparisons and won't come close.
- Add `searchInsert`:

```ts
export function searchInsert(nums: number[], target: number): number;
```

- Return the **first index `i` where `nums[i] >= target`**. If every element is smaller, return `nums.length`. This is where you'd insert `target` to keep the array sorted. It's often called the **lower bound**.
- For `searchInsert` only, `nums` **may contain duplicates**. With duplicates, return the index of the first copy.
- It must also be O(log n).

```ts
searchInsert([1, 3, 5, 6], 5);       // 2
searchInsert([1, 3, 5, 6], 2);       // 1
searchInsert([1, 3, 5, 6], 7);       // 4
searchInsert([2, 2, 2, 4], 2);       // 0
```

## L3 · Array of unknown size

You can't see the array. You can only read it through a reader:

```ts
export interface ArrayReader {
  /** Returns the value at index i, or OUT_OF_BOUNDS when i >= the hidden length. */
  get(index: number): number;
}
export const OUT_OF_BOUNDS = Number.MAX_SAFE_INTEGER; // given, already in the starter

export function searchUnknownSize(reader: ArrayReader, target: number): number;
```

- The hidden array is sorted, has no duplicates, and every real value is smaller than `OUT_OF_BOUNDS`. Its length is unknown and may be 0.
- Return the index of `target`, or `-1`.
- Use **O(log k)** reads, where k is the position of the target (or of the end of the array). The tests count calls to `get`: for a hidden array of 1,000,000 elements, you may make at most **60** reads.
- Never call `get` with a negative index.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
