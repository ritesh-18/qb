# 017 · Permutation in String

**Topic:** fixed-size sliding window, frequency counting · **Asked at:** Microsoft, Amazon, Meta, Oracle

Does a longer string contain some rearrangement of a shorter string as a contiguous block? Two strings are rearrangements (permutations, or anagrams) of each other exactly when they have the same character counts, so this becomes "slide a window of fixed size and compare counts". Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 017                  # your code
npm run test:solution -- 017     # the reference solution
```

---

## L1 · Is there a permutation inside?

```ts
export function checkInclusion(s1: string, s2: string): boolean;
```

- Return `true` if some substring of `s2` (contiguous) is a permutation of `s1`, meaning it has exactly the same characters with the same counts.
- For L1, the tests use lowercase letters `a` to `z` only.
- An empty `s1` is a permutation of the empty substring, so return `true`. If `s1` is longer than `s2`, return `false`.

```ts
checkInclusion('ab', 'eidbaooo'); // true   ('ba' at index 3)
checkInclusion('ab', 'eidboaoo'); // false
checkInclusion('adc', 'dcda');    // true   ('cda')
```

## L2 · O(n + m) for any characters

- Characters can now be any UTF-16 code units (uppercase, digits, symbols, CJK text). Comparison is case-sensitive.
- `checkInclusion` must run in **O(len(s1) + len(s2))** time, independent of the alphabet size.
  - Sorting each window is O(len(s2) · len(s1) log len(s1)): too slow.
  - Comparing two full count tables at every step is O(len(s2) · alphabet): also too slow when the alphabet is large. The tests use 20,000 different characters.
- Hint: keep a single number that tells you how many characters currently have the wrong count.

## L3 · All the starting positions

```ts
export function findAnagrams(s: string, p: string): number[];
```

- Return every index `i` such that `s.slice(i, i + p.length)` is a permutation of `p`, in **ascending order**. Windows may overlap.
- Any characters, as in L2. If `p` is empty, return every index from `0` to `s.length` inclusive (each position holds an empty substring). If `p` is longer than `s`, return `[]`.
- O(len(s) + len(p)) time.

```ts
findAnagrams('cbaebabacd', 'abc'); // [0, 6]
findAnagrams('abab', 'ab');        // [0, 1, 2]
findAnagrams('ab', '');            // [0, 1, 2]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
