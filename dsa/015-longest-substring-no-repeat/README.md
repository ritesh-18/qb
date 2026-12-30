# 015 · Longest Substring Without Repeating Characters

**Topic:** sliding window, hashing · **Asked at:** Amazon, Microsoft, Bloomberg, Adobe, and many Indian product companies as a first-round question

Find the length of the longest run of consecutive characters in a string where no character appears twice. This is the standard introduction to the **variable-size sliding window**: grow the window on the right, shrink it on the left when a rule breaks. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 015                  # your code
npm run test:solution -- 015     # the reference solution
```

---

## L1 · The length

```ts
export function lengthOfLongestSubstring(s: string): number;
```

- A **substring** is contiguous (unlike a subsequence).
- A "character" is one UTF-16 code unit, i.e. `s[i]` / `s.charCodeAt(i)`. Comparison is case-sensitive, and spaces and symbols are characters too.
- Return the length of the longest substring with all-distinct characters. `''` gives `0`.

```ts
lengthOfLongestSubstring('abcabcbb'); // 3  ('abc')
lengthOfLongestSubstring('bbbbb');    // 1
lengthOfLongestSubstring('pwwkew');   // 3  ('wke'; 'pwke' is a subsequence, not a substring)
```

## L2 · O(n), and return the substring

```ts
export function longestUniqueSubstring(s: string): string;
```

- `lengthOfLongestSubstring` must be **O(n)**, whatever the alphabet. The tests use 200,000 characters drawn from tens of thousands of different characters. "For each start, extend until a repeat" is O(n × alphabet) and won't finish.
- `longestUniqueSubstring(s)` returns the substring itself. If several have the maximum length, return the **leftmost** (smallest start index). `''` gives `''`. Also O(n).

```ts
longestUniqueSubstring('abcabcbb'); // 'abc'
longestUniqueSubstring('pwwkew');   // 'wke'
longestUniqueSubstring('abba');     // 'ab'
```

## L3 · At most k distinct characters

```ts
export function longestWithAtMostKDistinct(s: string, k: number): number;
```

- Return the length of the longest substring that contains **at most `k` different characters** (characters may repeat).
- `k` must be a non-negative integer, or throw a `RangeError`. `k = 0` gives `0`.
- O(n) time. The tests use 200,000 characters.

```ts
longestWithAtMostKDistinct('eceba', 2);  // 3  ('ece')
longestWithAtMostKDistinct('aa', 1);     // 2
longestWithAtMostKDistinct('abc', 10);   // 3
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
