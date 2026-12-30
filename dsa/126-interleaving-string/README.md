# 126 · Interleaving String

**Topic:** 2-D dynamic programming on strings · **Asked at:** Google, Amazon, Microsoft, Apple

Shuffle two decks of cards together the way a dealer riffles them: each card keeps its order within its own deck, but the two decks are woven together. Given two strings `s1` and `s2`, decide whether a third string `s3` could be such a weave. Then do it for long strings, and finally say which characters came from which string and how many ways there are. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 126                # your code
npm run test:solution -- 126   # the reference solution
```

---

## L1 · Is `s3` an interleaving of `s1` and `s2`?

```ts
export function isInterleave(s1: string, s2: string, s3: string): boolean;
```

- `s3` is an interleaving if you can split it into two subsequences that are exactly `s1` and `s2`, using every character of `s3` exactly once, and keeping the order of characters inside `s1` and inside `s2`.
- If `s3.length !== s1.length + s2.length`, the answer is `false`. Empty strings are allowed (`'', '', ''` is `true`).

```ts
isInterleave('aabcc', 'dbbca', 'aadbbcbcac'); // true
isInterleave('aabcc', 'dbbca', 'aadbbbaccc'); // false
isInterleave('ab', 'c', 'bac');               // false: 'b' can't come before 'a'
```

## L2 · Long inputs, little memory

Same function, harder limits:

- `s1` and `s2` can each be **2000 characters**, and inputs are built so that plain recursion (try both choices at every step) takes exponential time. Your solution must finish well under 1.5 s.
- One string can also be **200,000 characters** while the other is tiny.
- Use O(|s1| · |s2|) time and **O(|s2|) extra memory** (one row, not a full table).

## L3 · Which string did each character come from, and how many ways?

```ts
export const MOD = 1_000_000_007;
export function interleaveMask(s1: string, s2: string, s3: string): string | null;
export function countInterleavings(s1: string, s2: string, s3: string): number;
```

- A **mask** is a string of `'1'` and `'2'` with the same length as `s3`: character `k` of the mask says whether `s3[k]` was taken from `s1` or from `s2`.
- `interleaveMask` returns the **lexicographically smallest** valid mask (prefer taking from `s1` whenever that still leads to a full solution), or `null` if there is none. Inputs up to 1500 characters each.
- `countInterleavings` returns how many different valid masks there are, **modulo `MOD`**. It returns 0 for a length mismatch.

```ts
interleaveMask('ab', 'c', 'acb');      // '121'
countInterleavings('a', 'a', 'aa');    // 2  ('12' and '21')
countInterleavings('aaa', 'aa', 'aaaaa'); // 10
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
