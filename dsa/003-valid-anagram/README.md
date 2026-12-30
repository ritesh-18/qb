# 003 · Valid Anagram

**Pattern:** arrays & hashing (frequency counting) · **Asked at:** phone screens and online assessments (Amazon, Bloomberg, Uber, Zomato)

Two strings are anagrams if one is a rearrangement of the other: same characters, same counts, any order. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 003                  # your code
npm run test:solution -- 003     # the reference solution
```

---

## L1 · Are two words anagrams?

```ts
isAnagram('anagram', 'nagaram');   // true
isAnagram('rat', 'car');           // false
isAnagram('', '');                 // true
```

```ts
export function isAnagram(s: string, t: string): boolean;
```

- Both strings contain only lowercase English letters `a` to `z`, and may be empty.
- Return `true` if every letter appears the same number of times in both strings.
- Aim for O(n) time and O(1) extra space (the alphabet has a fixed size of 26).

## L2 · Find every anagram inside a longer string

Given a text `s` and a pattern `p` (both lowercase `a` to `z`), return the start index of **every** substring of `s` that is an anagram of `p`, in increasing order. Windows may overlap.

```ts
export function findAnagrams(s: string, p: string): number[];

findAnagrams('cbaebabacd', 'abc');   // [0, 6]    "cba" and "bac"
findAnagrams('abab', 'ab');          // [0, 1, 2]
findAnagrams('a', 'ab');             // []        pattern longer than text
```

- If `p` is empty, return `[]`.
- It must handle `s.length = 200,000` and `p.length = 10,000` in well under 1.5 seconds. Re-counting or re-sorting each window is far too slow, so update the counts as the window slides.

## L3 · Real-world text: Unicode

User input is not just `a` to `z`. Write a version that works for any Unicode text.

```ts
export function isAnagramUnicode(s: string, t: string): boolean;

isAnagramUnicode('😀a', 'a😀');                 // true
isAnagramUnicode('café', 'éfac');               // true
isAnagramUnicode('cafe\u0301', 'éfac');         // true  (é written as e + combining accent)
isAnagramUnicode('नमन', 'ननम');                // true
```

- Compare by **Unicode code points**, not UTF-16 code units. An emoji like 😀 is one character, even though JavaScript stores it as two code units (a "surrogate pair").
- First normalise both strings to **NFC** (`str.normalize('NFC')`), so `é` written as one code point and `é` written as `e` plus a combining accent count as the same character.
- Comparison is case-sensitive: `'A'` and `'a'` are different.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
