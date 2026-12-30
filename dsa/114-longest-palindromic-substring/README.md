# 114 · Longest Palindromic Substring

**Topic:** dynamic programming, expand around centre · **Asked at:** Amazon, Microsoft, Adobe, Goldman Sachs, Walmart

A palindrome reads the same forwards and backwards (`"racecar"`, `"abba"`). Given a string, find its longest contiguous piece that is a palindrome. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 114                  # your code
npm run test:solution -- 114     # the reference solution
```

---

## L1 · The longest palindromic substring

```ts
export function longestPalindrome(s: string): string;
```

```ts
longestPalindrome('babad');  // 'bab'   ('aba' is just as long, but 'bab' starts first)
longestPalindrome('cbbd');   // 'bb'
longestPalindrome('abcde');  // 'a'
longestPalindrome('');       // ''
```

- **Input:** any string, `0 <= s.length <= 5,000`. Compare characters exactly (case-sensitive, by UTF-16 code unit; the tests use plain ASCII).
- **Output:** the longest substring that is a palindrome. A substring is contiguous.
- **Ties:** if several palindromes share the maximum length, return the one that **starts earliest**.
- An empty string returns `''`. Every non-empty string has an answer of at least one character.

## L2 · O(n²) time, O(1) extra space

- Checking every substring is O(n³) (n² substrings, each checked in O(n)). That's too slow for 5,000 characters.
- Get to **O(n²) time**, and aim for **O(1) extra space** (no n × n table). The tests run 5,000-character strings, including the worst cases for the usual approaches, and expect well under 1.5 seconds.

## L3 · Longest palindromic subsequence

```ts
export function longestPalindromicSubsequence(s: string): string;
```

- A *subsequence* keeps the characters in order but may skip some (`"ace"` is a subsequence of `"abcde"`).
- Return **one** longest palindromic subsequence of `s`. Any longest one is accepted. The tests check that it is a palindrome, that it really is a subsequence of `s`, and that no longer one exists.
- `''` returns `''`. Strings go up to 2,000 characters; O(n²) time and space is expected.

```ts
longestPalindromicSubsequence('bbbab');      // 'bbbb'
longestPalindromicSubsequence('character');  // a 5-letter answer such as 'carac'
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
