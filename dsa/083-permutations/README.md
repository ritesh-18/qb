# 083 · Permutations

**Topic:** backtracking, in-place array tricks · **Asked at:** Amazon, Meta, Microsoft, Bloomberg, Goldman Sachs

A permutation is one ordering of a list. List every permutation of distinct numbers, then step from one permutation to the next in place, then handle input with repeated values. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 083                  # your code
npm run test:solution -- 083     # the reference solution
```

**Constraints:** L1 is tested with up to 8 numbers (40,320 permutations). L2 runs on arrays of up to 1,000,000 elements. L3 is tested with up to 14 numbers, many of them equal.

---

## L1 · All permutations of distinct numbers

```ts
export function permute(nums: number[]): number[][];
```

```ts
permute([1, 2, 3]);
// [[1,2,3], [1,3,2], [2,1,3], [2,3,1], [3,1,2], [3,2,1]]   (any order)

permute([]);     // [[]]
permute([-5]);   // [[-5]]
```

- Return all `n!` orderings, each exactly once, each as its own array. The order of the list isn't checked.
- If `nums` has a duplicate value, throw a `RangeError`.

## L2 · Next permutation, in place

```ts
export function nextPermutation(nums: number[]): void;
```

```ts
const a = [1, 2, 3];
nextPermutation(a);   // a is now [1, 3, 2]
nextPermutation(a);   // a is now [2, 1, 3]

const b = [3, 2, 1];
nextPermutation(b);   // b is now [1, 2, 3]   (the last one wraps around to the first)
```

- Rearrange `nums` into the next permutation in **lexicographic** (dictionary) order: the smallest ordering that is strictly larger than the current one.
- If `nums` is already the largest ordering (non-increasing), rearrange it into the smallest (non-decreasing).
- **Constraints:** modify the array you were given (don't return a new one), use **O(1) extra space**, and run in **O(n)** time. The tests do one step on a 1,000,000-element array.
- Duplicates are allowed here (`[1, 1, 2]` → `[1, 2, 1]`). Empty and one-element arrays stay as they are.

## L3 · Unique permutations when values repeat

```ts
export function permuteUnique(nums: number[]): number[][];
```

```ts
permuteUnique([1, 1, 2]);   // [[1,1,2], [1,2,1], [2,1,1]]   (any order)
permuteUnique([4, 4, 4]);   // [[4,4,4]]
```

- Return each **distinct** ordering exactly once.
- Don't generate all `n!` orderings and then remove duplicates: `[1×7, 2×7]` has only 3,432 distinct orderings, but 14! is about 87 billion. The tests time that case.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
