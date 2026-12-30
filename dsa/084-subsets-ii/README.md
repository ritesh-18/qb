# 084 · Subsets II (with duplicates)

**Topic:** backtracking, deduplication · **Asked at:** Amazon, Meta, Microsoft, Bloomberg

Like Subsets (081), but the input may contain repeated values, and the answer must contain each **distinct** subset only once. Then make the work depend on the size of the answer, not on `2^n`, and finally restrict to subsets of one size. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 084                  # your code
npm run test:solution -- 084     # the reference solution
```

**Input:** `nums`, an array of integers that may repeat and may be negative. **Output:** an array of subsets.

**Rules for every level:**

- Two subsets are the same if they contain the same values with the same counts. `[1, 2]` taken from the first or the second `2` is still `[1, 2]`.
- **Each subset must be sorted in non-decreasing order.** The order of the list isn't checked.
- Don't change the input array.

---

## L1 · Every distinct subset

```ts
export function subsetsWithDup(nums: number[]): number[][];
```

```ts
subsetsWithDup([1, 2, 2]);
// [[], [1], [1, 2], [1, 2, 2], [2], [2, 2]]   (any order)

subsetsWithDup([5, 5, 5]);   // [[], [5], [5, 5], [5, 5, 5]]
subsetsWithDup([]);          // [[]]
```

## L2 · Work proportional to the answer

Same function, stricter performance:

- If a value appears `c` times, a subset can take 0 to `c` copies of it, so the number of distinct subsets is the product of `(c + 1)` over all distinct values. Your time must be close to that number, **not** `2^n`.
- The tests use 60 numbers made of 3 values with 20 copies each. That's `21^3 = 9,261` distinct subsets but `2^60` index subsets, so "generate everything, then remove duplicates with a Set" can't pass. They also use 1,000 copies of one value (1,001 subsets).

## L3 · Distinct subsets of exactly k elements

```ts
export function subsetsWithDupOfSize(nums: number[], k: number): number[][];
```

```ts
subsetsWithDupOfSize([1, 2, 2, 3], 2);   // [[1, 2], [1, 3], [2, 2], [2, 3]]
subsetsWithDupOfSize([4, 4], 0);         // [[]]
subsetsWithDupOfSize([4, 4], 3);         // []
```

- Same rules, but only subsets with exactly `k` elements.
- Throw a `RangeError` if `k` is negative or not an integer. `k > nums.length` returns `[]`.
- Stop exploring a branch as soon as there aren't enough elements left to reach size `k`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
