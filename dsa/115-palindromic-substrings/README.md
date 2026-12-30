# 115 · Palindromic Substrings

**Topic:** dynamic programming, expand around centre · **Asked at:** Meta, Amazon, Microsoft, LinkedIn

Count how many substrings of a string are palindromes. Substrings at different positions count separately, even if their text is the same. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 115                  # your code
npm run test:solution -- 115     # the reference solution
```

---

## L1 · Count them

```ts
export function countSubstrings(s: string): number;
```

```ts
countSubstrings('abc');  // 3   (a, b, c)
countSubstrings('aaa');  // 6   (a, a, a, aa, aa, aaa)
countSubstrings('aba');  // 4   (a, b, a, aba)
countSubstrings('');     // 0
```

- **Input:** any string, `0 <= s.length <= 5,000`. Characters are compared exactly (case-sensitive, by UTF-16 code unit).
- **Output:** the number of pairs `(i, j)` with `i <= j` such that `s[i..j]` reads the same both ways. Every single character counts.

## L2 · O(n²) time, O(1) extra space

- Checking all substrings one by one is O(n³). Reach **O(n²) time** with **O(1) extra space** (no n × n table).
- The tests use 5,000-character inputs, including all-equal and alternating strings (the worst cases), and expect each to finish well under 1.5 seconds.

## L3 · Fewest cuts into palindromes

```ts
export function minPalindromeCuts(s: string): number;
```

- Split `s` into contiguous pieces so that **every piece is a palindrome**. Return the **minimum number of cuts** needed (pieces minus one).
- `''`, a single character, and any string that is already a palindrome need `0` cuts.
- Strings go up to 2,000 characters. Aim for O(n²) time.

```ts
minPalindromeCuts('aab');      // 1   (aa | b)
minPalindromeCuts('ababbab');  // 1   (a | babbab)
minPalindromeCuts('abcde');    // 4
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
