# 085 · Combination Sum II

**Topic:** backtracking, duplicates, pruning · **Asked at:** Amazon, Microsoft, Adobe, LinkedIn, Walmart

You get positive integers (`candidates`, which **may repeat**) and a `target`. Find every distinct combination that adds up to the target, using **each element at most once**. Then return them in sorted order and stay fast with heavy duplicates, and finally pick `k` distinct numbers from a range (Combination Sum III). Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 085                  # your code
npm run test:solution -- 085     # the reference solution
```

**How this differs from 082:** in 082 each candidate can be reused without limit and candidates are distinct. Here each *element* can be used once, but equal values can appear several times in the input, and the output must not contain the same combination twice.

---

## L1 · Each element at most once, no duplicate combinations

```ts
export function combinationSum2(candidates: number[], target: number): number[][];
```

```ts
combinationSum2([10, 1, 2, 7, 6, 1, 5], 8);
// [[1, 1, 6], [1, 2, 5], [1, 7], [2, 6]]   (L1: any order)

combinationSum2([2, 5, 2, 1, 2], 5);   // [[1, 2, 2], [5]]
combinationSum2([3, 3], 9);            // []   only two 3s exist
combinationSum2([4, 6], 0);            // [[]]
```

- A value can appear in a combination as many times as it appears in `candidates`, no more.
- Each combination must be in **non-decreasing** order. For L1 the order of the list isn't checked.
- Don't change the input array.
- Throw a `RangeError` if a candidate is zero, negative or not an integer, or if `target` is negative or not an integer.

## L2 · Sorted output, fast with heavy duplicates

Same function, stricter:

- The list must be in **lexicographic** order (compare element by element; a shorter prefix comes first).
- It must be fast when values repeat a lot. The tests include 100 ones with target 50 (one answer, but C(100, 50) ways to choose the elements) and 30 ones plus 30 twos with target 30 (16 answers). Each must take well under 1.5 s.

## L3 · k distinct numbers from 1..maxValue (Combination Sum III)

```ts
export function combinationSumK(k: number, n: number, maxValue?: number): number[][];   // maxValue defaults to 9
```

```ts
combinationSumK(3, 7);        // [[1, 2, 4]]
combinationSumK(3, 9);        // [[1, 2, 6], [1, 3, 5], [2, 3, 4]]
combinationSumK(4, 1);        // []
combinationSumK(6, 30, 1000); // 26 combinations, the first is [1, 2, 3, 4, 5, 15]
```

- Return every set of exactly `k` **different** numbers from `1..maxValue` that adds up to `n`.
- Each combination ascending, the list in lexicographic order.
- Throw a `RangeError` if `k < 1`, `maxValue < 1`, or `k`, `n` or `maxValue` isn't an integer.
- **Prune with bounds.** `maxValue` can be 1,000, where trying every set of 6 numbers would mean about 10^15 sets. Before going deeper, check that `n` is still between the smallest and largest sum you could make with the numbers left.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
