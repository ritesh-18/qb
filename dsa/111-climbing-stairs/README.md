# 111 · Climbing Stairs

**Topic:** 1-D dynamic programming · **Asked at:** a common warm-up at Amazon, Adobe, Microsoft and many startup screens

A staircase has `n` steps. Each move takes you up 1 step or 2 steps. Count how many different sequences of moves take you from the bottom (step 0) to exactly the top (step `n`). Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 111                  # your code
npm run test:solution -- 111     # the reference solution
```

---

## L1 · Count the ways

```ts
export function climbStairs(n: number): number;
```

```ts
climbStairs(2); // 2   (1+1, 2)
climbStairs(3); // 3   (1+1+1, 1+2, 2+1)
climbStairs(0); // 1   (the empty climb: you are already at the top)
```

- **Input:** an integer `n`, `0 <= n <= 70`. The answer for `n = 70` still fits exactly in a JavaScript number.
- **Output:** the number of distinct ordered sequences of 1s and 2s that add up to `n`. Order matters: `1+2` and `2+1` are different.
- `climbStairs(0)` is `1`.
- If `n` is negative or not an integer, throw a `RangeError`.
- Don't use plain recursion without memory: it takes exponential time and the tests call `n = 70`.

## L2 · Huge `n`, answer modulo a prime

```ts
export function climbStairsMod(n: number, mod?: number): number; // mod defaults to 1_000_000_007
```

- Same count as L1, returned **modulo `mod`** (default `1_000_000_007`), for `0 <= n <= 10^15`.
- **Required complexity: O(log n)** time. An O(n) loop would need 10^15 iterations. The tests call this function 3,000 times with `n` near `10^15` and expect it to finish in well under 1.5 seconds.
- Throw a `RangeError` for negative or fractional `n`, or for `mod < 1`.
- Hint: products of two numbers below 10^9 can exceed `Number.MAX_SAFE_INTEGER`. Use `BigInt` for the multiplications, or another exact method.

```ts
climbStairsMod(10, 7);      // 89 % 7 = 5
climbStairsMod(1e15);       // some value in [0, 1_000_000_007)
```

## L3 · Any step sizes, and list every climb

```ts
export function climbStairsWithSteps(n: number, steps: number[]): number;
export function listClimbs(n: number, steps: number[]): number[][];
```

- Now a single move can be any size in `steps`, for example `[1, 3, 5]`.
- `climbStairsWithSteps` returns the number of ordered sequences of allowed moves that add up to `n`. Tests keep the answer within safe-integer range.
- `listClimbs` returns every such sequence, in **lexicographic order** (compare element by element, smaller first; a shorter list that is a prefix of a longer one can't happen because every list sums to `n`).
- Duplicate values in `steps` are ignored. `steps` may be in any order.
- `n = 0` gives one climb: the empty one (`1`, and `[[]]`). If no climb is possible, return `0` and `[]`.
- Throw a `RangeError` if `n` is invalid or any step is not a positive integer.

```ts
listClimbs(4, [2, 1]);
// [[1,1,1,1], [1,1,2], [1,2,1], [2,1,1], [2,2]]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
