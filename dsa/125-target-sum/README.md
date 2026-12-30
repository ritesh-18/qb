# 125 · Target Sum

**Topic:** dynamic programming (0/1 knapsack in disguise) · **Asked at:** Meta, Amazon, Google, Microsoft, Uber

Put a `+` or a `-` in front of every number in a list, then add everything up. How many sign choices hit an exact target? Then make the list long, and finally print every working expression. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 125                # your code
npm run test:solution -- 125   # the reference solution
```

---

## L1 · Count the sign assignments

```ts
export function findTargetSumWays(nums: number[], target: number): number;
```

- `nums` holds non-negative integers; `target` is any integer (it can be negative).
- Every number must get exactly one sign. Return how many of the `2^n` sign choices make the total equal `target`.
- Two choices are different if any position has a different sign, so a `0` doubles the count (`+0` and `-0` both count).
- An empty list has one choice (the empty sum, which is 0).
- Throw a `RangeError` if a number is negative or not an integer, or if `target` is not an integer.
- L1 inputs are small (up to about 20 numbers), and the answer fits in a `number`.

```ts
findTargetSumWays([1, 1, 1, 1, 1], 3); // 5  (one of the five 1s gets the minus)
findTargetSumWays([2, 3, 5], 1);       // 0
findTargetSumWays([0, 0, 0], 0);       // 8
```

## L2 · Long lists, modulo 1e9+7

```ts
export const MOD = 1_000_000_007;
export function targetSumWaysMod(nums: number[], target: number): number;
```

- Same count, returned **modulo `MOD`**, same validation.
- Up to **1000 numbers** with a total of up to about 40,000. Trying all `2^n` choices is hopeless. Use time proportional to `n · total` (pseudo-polynomial) and O(total) memory. Well under 1.5 s.

## L3 · List every expression

```ts
export function listExpressions(nums: number[], target: number): string[];
```

- Return every sign choice that hits `target`, written as one string: each number with its sign in front, concatenated, e.g. `'+1-1+1+1+1'`. Zero is written `'+0'` or `'-0'`.
- Return them **sorted** in normal string order (`'+'` sorts before `'-'`, so a plus is "smaller" at the first position where two expressions differ).
- An empty list gives `['']` for target 0 and `[]` otherwise.
- Inputs have up to about 22 numbers. The output can be large, but your search should **prune** branches that can no longer reach the target, so a case with a single answer finishes fast.

```ts
listExpressions([0, 2], 2); // ['+0+2', '-0+2']
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
