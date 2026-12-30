# 082 · Combination Sum

**Topic:** backtracking, pruning, DP · **Asked at:** Amazon, Microsoft, Adobe, Uber, Airbnb

You get distinct positive integers (`candidates`) and a `target`. Find every combination of candidates that adds up to the target, where **each candidate may be used any number of times**. Then make the search fast and output-sensitive, and finally count *ordered* sequences instead of listing combinations. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 082                  # your code
npm run test:solution -- 082     # the reference solution
```

**Constraints:** candidates are distinct positive integers. `target` is a non-negative integer. For L2, `candidates.length × target` is at most about 5 million.

---

## L1 · Every combination

```ts
export function combinationSum(candidates: number[], target: number, limit?: number): number[][];
```

```ts
combinationSum([2, 3, 6, 7], 7);   // [[2, 2, 3], [7]]
combinationSum([2, 3, 5], 8);      // [[2, 2, 2, 2], [2, 3, 3], [3, 5]]
combinationSum([2], 1);            // []
combinationSum([4, 6], 0);         // [[]]   one way to make 0: pick nothing
```

- A combination is a **multiset**: `[2, 2, 3]` and `[3, 2, 2]` are the same and must appear once.
- For L1, the order of combinations and of numbers inside them isn't checked.
- Throw a `RangeError` if a candidate is zero, negative, not an integer or repeated, or if `target` is negative or not an integer.

## L2 · Sorted, limited and output-sensitive

Same function, stricter rules:

- Each combination is in **non-decreasing** order, and the list is in **lexicographic** order (compare element by element; a shorter prefix comes first).
- The optional `limit` (default `Infinity`) returns only the first `limit` combinations in that order. `limit` must be a non-negative integer or `Infinity`, otherwise throw a `RangeError`.
- **Output-sensitive:** the time must depend on how many answers you produce, not on how many dead branches exist. The tests include:
  - the first 500 combinations of `1..100` summing to `500` (there are astronomically many in total), and
  - candidates `10, 12, 14, ..., 200` plus `301`, with target `1001` and limit 50. Every answer needs an odd number of 301s, so a plain search wastes its time trying sums made only of even numbers. It must finish in well under 1.5 s.

```ts
combinationSum([5, 3, 2], 8, 2);   // [[2, 2, 2, 2], [2, 3, 3]]
```

## L3 · Count ordered sequences (Combination Sum IV)

```ts
export const MOD = 1_000_000_007;
export function combinationSum4(nums: number[], target: number): number;
```

```ts
combinationSum4([1, 2, 3], 4);   // 7: 1111, 112, 121, 211, 22, 13, 31
combinationSum4([9], 3);         // 0
combinationSum4([4, 5], 0);      // 1  (the empty sequence)
```

- Now **order matters**: `1+2` and `2+1` count separately. Reuse is allowed.
- Return the count **modulo `MOD`** (it grows very fast). The tests use targets up to 10,000.
- Same `RangeError` rules as L1.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
