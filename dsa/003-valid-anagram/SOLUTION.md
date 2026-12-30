# 003 · Valid Anagram: Solution and analysis

## Why interviewers ask this

- **It tests frequency counting**, one of the most reused tricks in string problems. Sorting both strings works in O(n log n); counting works in O(n) with a fixed 26-slot array.
- **The sliding-window follow-up is the real test.** "Find all anagrams of `p` in `s`" (L2) is where people either update counts incrementally, or re-count every window and time out. It's the same skill you need for "minimum window substring" and "permutation in string".
- **The Unicode follow-up checks production awareness.** In JavaScript, `'😀'.length === 2`. Search features, spell checkers and word games deal with accents and emoji every day, and code that indexes by `charCodeAt` quietly gives wrong answers.

**At SDE-2 level, they expect you to:** give the counting solution with the right complexity immediately, write the sliding window without off-by-one errors, and know what a surrogate pair and Unicode normalisation are when the interviewer asks "what about Unicode?"

## The key idea

**Two strings are anagrams exactly when their character counts are equal.** For `a` to `z`, use one array of 26 counters: add 1 for each letter of `s`, subtract 1 for each letter of `t`. Anagrams leave every counter at zero.

```
s = "aab", t = "aba"
after s:   a:+2  b:+1
after t:   a: 0  b: 0    -> anagram
```

**For L2, slide a window of length `|p|` across `s`.** Each step adds one character on the right and removes one on the left. Keep a counter called `mismatched`: the number of letters whose count in the window differs from the count in `p`. A window is an anagram exactly when `mismatched === 0`. Each step changes two letters, so updating `mismatched` is O(1).

```
s = "cbaebabacd", p = "abc"
window [cba] mismatched 0  -> 0
window [bae] mismatched 2
...
window [bac] mismatched 0  -> 6
```

(A simpler O(26·n) version compares the two 26-element arrays at every step. That's fine too, and worth mentioning first.)

## How to recognise this pattern

- "Same characters in any order", "permutation of", "rearrangement of": compare frequency counts, not positions.
- "Every substring of length k that ..." means a fixed-size sliding window with incremental updates.
- A small, known alphabet means you can use an array instead of a hash map.

Other problems that use it: **Group Anagrams (004)**, **Permutation in String**, **Minimum Window Substring**, **Ransom Note**.

## Approaches

**1. Sort both strings: O(n log n) time, O(n) space.**

```
return sorted(s) == sorted(t)
```

Short and correct. In JavaScript `[...s].sort().join('')` also needs O(n) memory.

**2. Hash map of counts: O(n) time, O(k) space** where k is the number of distinct characters. Works for any alphabet.

**3. Fixed array of 26: O(n) time, O(1) space.** Optimal for lowercase English.

```
if len(s) != len(t): return false
counts = [0] * 26
for i in range(len(s)): counts[s[i]]++; counts[t[i]]--
return all counts are 0
```

**For L2:** brute force sorts each window, O((n - m) · m log m). Re-counting each window is O((n - m) · m). The sliding window is O(n + m).

**How to talk through it:** "Sorting both strings works, O(n log n). Since anagrams just means equal letter counts, I can count instead, which is O(n), and with only 26 letters the count array is constant space. For the find-all version I don't want to rebuild the counts for every window, so I'll slide: add the new right character, remove the old left one, and track how many letters are still mismatched."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Compare two strings | Early exit on different lengths; one 26-slot array, `+1` / `-1`. |
| L2 | All anagram windows in a long text | Fixed-size sliding window; a `mismatched` counter makes each step O(1). |
| L3 | Any Unicode text | `normalize('NFC')`, iterate with `for...of` (code points), count in a `Map`. |

### What goes wrong with Unicode

- **Surrogate pairs.** JavaScript strings are UTF-16. Characters outside the Basic Multilingual Plane (most emoji, mathematical letters) are stored as two code units. `charCodeAt` and `s[i]` see the halves. Two different strings can contain the *same halves in a different pairing*, so counting code units says "anagram" when it isn't. The test with U+1F600 and U+1D400 builds exactly that case. `for (const ch of s)` and `Array.from(s)` iterate by code point.
- **Normalisation.** `é` can be stored as one code point (U+00E9) or as `e` followed by a combining accent (U+0301). They look identical. `normalize('NFC')` turns the second form into the first.
- **Beyond this:** some "characters" users see are several code points (flags, family emoji, Devanagari conjuncts). These are called **grapheme clusters**. `Intl.Segmenter` splits text into them. That's a good thing to mention even though the tests don't require it.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function findAnagrams(s: string, p: string): number[] {
  const m = p.length;
  if (m === 0 || m > s.length) return [];
  const diff = new Int32Array(26);                 // window count - pattern count
  for (let i = 0; i < m; i++) diff[p.charCodeAt(i) - 97]!--;
  let mismatched = diff.reduce((n, d) => n + (d !== 0 ? 1 : 0), 0);
  const bump = (c: number, delta: number) => {
    const before = diff[c]!, after = before + delta;
    diff[c] = after;
    if (before === 0) mismatched++;                // was matching, now isn't
    else if (after === 0) mismatched--;            // wasn't matching, now is
  };
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    bump(s.charCodeAt(i) - 97, +1);                // enter on the right
    if (i >= m) bump(s.charCodeAt(i - m) - 97, -1); // leave on the left
    if (i >= m - 1 && mismatched === 0) out.push(i - m + 1);
  }
  return out;
}

export function isAnagramUnicode(s: string, t: string): boolean {
  const counts = new Map<string, number>();
  for (const ch of s.normalize('NFC')) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  for (const ch of t.normalize('NFC')) {
    const c = counts.get(ch);
    if (!c) return false;
    if (c === 1) counts.delete(ch); else counts.set(ch, c - 1);
  }
  return counts.size === 0;
}
```

Note that the Unicode version can't compare `s.length` and `t.length` first: `'cafe\u0301'` has 5 code units and `'éfac'` has 4, yet they're anagrams after normalisation.

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `isAnagram` | O(n) | O(1), 26 counters |
| `findAnagrams` | O(n + m) | O(1) plus the output |
| `isAnagramUnicode` | O(n) | O(k), k distinct code points |

## Common mistakes

1. **Forgetting the length check**, then using a single loop over `s` that never reads the end of a longer `t`.
2. **Checking only that every letter of `s` is in `t`** (a set check). `"aab"` and `"abb"` have the same letters but different counts.
3. **Re-counting each window in L2**, which turns O(n) into O(n·m) and times out on the 200k test.
4. **Off-by-one in the window**: recording a result before the window is full (`i >= m - 1` is the first full window) or removing `s[i - m + 1]` instead of `s[i - m]`.
5. **Using `s[i]` or `charCodeAt` on Unicode text**, splitting surrogate pairs.
6. **Comparing lengths before normalising** in the Unicode version.
7. **Mixing up case rules.** Decide and say whether `'A'` equals `'a'`. Here it doesn't; `toLowerCase()` is locale-sensitive in some languages (Turkish dotted i), so don't add it silently.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| detects / rejects anagrams | The core behaviour, including same letters with different counts (mistake 2). |
| empty and single letters | Edge cases and the length check (mistake 1). |
| random vs sorting | 300 seeded word pairs, half of them true anagrams. |
| overlapping windows | `'abab'` and `'aaaa'` check that every window start is reported. |
| empty or long pattern | Boundary handling for the window. |
| `findAnagrams` random vs brute | 300 seeded cases against a sort-every-window reference. |
| 200k text, 10k pattern | Re-counting each window is about 2 billion steps (mistake 3). |
| emoji, code points vs code units | Catches counting UTF-16 halves (mistake 5). |
| composed vs decomposed é | Normalisation, and lengths that differ (mistake 6). |
| Devanagari, case, empty | Other scripts work; case-sensitivity is explicit. |

## How to test

```bash
cd practice/dsa
npm test -- 003
npx vitest 003                  # watch mode
npx vitest run 003 -t "L2"      # one level
npm run test:solution -- 003
```

## Follow-up questions to expect

- **"Return the minimum number of changes to make them anagrams."** Count the differences: the answer is the sum of positive entries in `count(s) - count(t)` (for equal lengths).
- **"Strings are 10 GB each and on disk."** Stream both files in chunks and update one count table. You never need the whole string in memory, only the counts.
- **"Is `p` a permutation of some substring of `s`? Just true or false."** Same window; return on the first `mismatched === 0`. That's LeetCode's "Permutation in String".
- **"Characters the user sees, not code points."** Use `Intl.Segmenter` with `granularity: 'grapheme'` to split into grapheme clusters, then count those. Mention the cost: it's much slower than counting code units.
- **"Ignore spaces and punctuation, like 'Dormitory' and 'dirty room'."** Normalise first (lowercase with a known locale, strip non-letters with `/\p{L}/u`), then count. Make the normalisation rules explicit; they're a product decision.
