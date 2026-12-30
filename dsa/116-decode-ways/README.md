# 116 · Decode Ways

**Topic:** 1-D dynamic programming · **Asked at:** Meta, Google, Amazon, Microsoft, Uber

A message of capital letters was encoded with `A → 1`, `B → 2`, …, `Z → 26`, and the numbers were written next to each other without separators. Given the digit string, count how many different letter messages could have produced it. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 116                  # your code
npm run test:solution -- 116     # the reference solution
```

---

## L1 · Count the decodings

```ts
export function numDecodings(s: string): number;
```

```ts
numDecodings('12');     // 2   ("AB" from 1,2 or "L" from 12)
numDecodings('226');    // 3   (2,2,6 · 22,6 · 2,26)
numDecodings('06');     // 0   ("06" is not a valid code, and "0" alone is not a letter)
numDecodings('11106');  // 2   (1,1,10,6 · 11,10,6)
```

- **Input:** a string of digits, `0 <= s.length <= 70`, so the count always fits in a JavaScript number.
- A valid piece is either one digit `1`–`9`, or two digits forming `10`–`26`. A piece can never start with `0`.
- **Output:** the number of ways to split the whole string into valid pieces. If no split works, return `0`.
- `''` returns `0` (there is no message to decode).
- If `s` contains anything other than the digits `0`–`9`, throw a `TypeError`.

## L2 · A million digits

```ts
export function numDecodingsMod(s: string, mod?: number): number; // mod defaults to 1_000_000_007
```

- Same count, modulo `mod`, for strings up to **1,000,000** digits.
- **O(n) time, O(1) extra space.** Plain recursion is exponential; recursion with a memo is O(n) but can overflow the call stack at this length. The tests run a million-digit string and expect it to finish well under 1.5 seconds.
- Same validation as L1, plus `RangeError` if `mod < 1`.

## L3 · Wildcards

```ts
export function numDecodingsWildcard(s: string, mod?: number): number; // mod defaults to 1_000_000_007
```

- `s` may now also contain `*`, which stands for **any digit from 1 to 9** (never 0). Count the decodings over every possible replacement, modulo `mod`.
- Strings go up to 500,000 characters. Throw a `TypeError` for characters other than digits and `*`; `''` returns `0`.

```ts
numDecodingsWildcard('*');   // 9
numDecodingsWildcard('1*');  // 18   (9 ways as two single digits, plus 11..19 as one piece)
numDecodingsWildcard('**');  // 96
numDecodingsWildcard('*0');  // 2    (only 10 and 20)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
