# 128 · Distinct Subsequences

**Topic:** 2-D dynamic programming on strings (counting) · **Asked at:** Google, Amazon, Bloomberg, Adobe

Count in how many ways a short string `t` can be "picked out" of a longer string `s` by deleting characters. Two ways are different if they use a different set of **positions** in `s`, even if the resulting text is the same. Then make the strings long, then let `s` arrive as a stream. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 128                # your code
npm run test:solution -- 128   # the reference solution
```

---

## L1 · Count the ways `t` appears as a subsequence of `s`

```ts
export function numDistinct(s: string, t: string): number;
```

- Return the number of different sets of positions `i1 < i2 < ... < ik` in `s` such that `s[i1] s[i2] ... s[ik]` equals `t`.
- An empty `t` appears exactly **once** in any `s` (choose no positions). A non-empty `t` never appears in an empty `s`.
- Characters are compared exactly (case-sensitive, UTF-16 code units).
- L1 inputs are small (`s` up to 40 characters) so every count, including intermediate ones, fits exactly in a `number`.

```ts
numDistinct('rabbbit', 'rabbit'); // 3: which of the three b's to drop
numDistinct('babgbag', 'bag');    // 5
numDistinct('abc', '');           // 1
```

## L2 · Modulo 1e9+7, long strings

```ts
export const MOD = 1_000_000_007;
export function numDistinctMod(s: string, t: string): number;
```

- Same count, returned **modulo `MOD`**.
- `s` up to **20,000** characters and `t` up to **1,000**, well under 1.5 s.
- Use O(|s| · |t|) time and **O(|t|) extra memory**: one row, not a full table.

## L3 · A streaming counter, and distinct subsequences of one string

```ts
export class SubsequenceCounter {
  constructor(t: string);
  push(chunk: string): void; // the next piece of s (may be empty)
  count(): number;           // ways t appears in everything pushed so far, modulo MOD
}

export function countDistinctSubsequences(s: string): number;
```

- `SubsequenceCounter` must give exactly the same answer as `numDistinctMod(allChunksJoined, t)`, however `s` is split into chunks, and `count()` may be called at any time. Memory must stay O(|t|), whatever the stream length.
  - A stream of **1,000,000 characters** with a 26-character `t` must be quick. Hint: a character of `s` only affects the positions of `t` that hold the same character.
- `countDistinctSubsequences(s)` is a different, classic follow-up: count how many **different non-empty strings** can be formed as subsequences of `s`, modulo `MOD`. Here two picks with the same text count once.

```ts
const c = new SubsequenceCounter('bag');
c.push('bab'); c.push('g');
c.count(); // 1
c.push('bag');
c.count(); // 5 (same as numDistinct('babgbag', 'bag'))

countDistinctSubsequences('aba'); // 6: a, b, ab, aa, ba, aba
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
