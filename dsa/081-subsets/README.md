# 081 · Subsets

**Topic:** backtracking · **Asked at:** Amazon, Meta, Google, Microsoft, Uber

You get a list of distinct integers. Return every possible subset of it (this set of all subsets is called the *power set*). Then produce them lazily so memory stays small, and finally keep only the subsets that add up to a target. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 081                  # your code
npm run test:solution -- 081     # the reference solution
```

**Input:** `nums`, an array of distinct integers (they may be negative). **Output:** an array of arrays.

**Constraints:** L1 is tested with up to 10 numbers, L2 with up to 40 (lazily), L3 with up to 12. Values fit easily in a normal JS number.

**Order doesn't matter.** Neither the order of the subsets nor the order of numbers inside a subset is checked. The tests sort both before comparing.

---

## L1 · Every subset

```ts
export function subsets(nums: number[]): number[][];
```

```ts
subsets([1, 2, 3]);
// [[], [1], [1, 2], [1, 2, 3], [1, 3], [2], [2, 3], [3]]   (any order)

subsets([]);    // [[]]          the empty set has one subset: itself
subsets([-7]);  // [[], [-7]]
```

- Return all `2^n` subsets, each exactly once. The empty subset is always included.
- Every subset in the result must be its **own array**. Don't push the same working array more than once.
- If `nums` contains a duplicate value, throw a `RangeError`. (Duplicates are question 084.)

## L2 · Lazy, with O(n) memory

```ts
export function* subsetsLazy(nums: number[]): Generator<number[], void, undefined>;
```

```ts
for (const s of subsetsLazy([1, 2, 3])) console.log(s);   // 8 subsets, one at a time
```

- Yield the same `2^n` subsets as L1, each exactly once, in any order.
- **Harder constraint:** apart from the array you yield, keep only O(n) state. Don't build the full list. The tests ask for the first 2,000 subsets of **40** numbers (2^40 subsets exist) and expect them in under 500 ms, so an eager solution can't pass.
- Each yielded array must be a fresh copy: if the caller changes it, later subsets must not change.
- Same `RangeError` rule for duplicates. (Because it's a generator, the error appears on the first `next()` call.)

## L3 · Subsets with a given sum

```ts
export function subsetsWithSum(nums: number[], target: number): number[][];
```

```ts
subsetsWithSum([1, 2, 3, 4], 5);    // [[1, 4], [2, 3]]
subsetsWithSum([-3, 1, 2, 5], 0);   // [[], [-3, 1, 2]]   the empty subset sums to 0
subsetsWithSum([2, 4, 6], 5);       // []
```

- Return every subset whose elements add up to exactly `target`.
- Numbers can be negative, so "stop once the running sum passes the target" is **not** a safe shortcut.
- Same `RangeError` rule for duplicates.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
