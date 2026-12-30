# 017 · Permutation in String: Solution and analysis

## Why interviewers ask this

- **It's the cleanest fixed-size sliding window.** The window size is known (`len(s1)`), so the only question is how to update its state in O(1) as it moves one step: one character enters, one leaves.
- **It tests the "anagram = same counts" insight.** Candidates who try to generate permutations (n! of them) are filtered out immediately. Candidates who sort each window pass but slowly. The expected answer compares counts.
- **The L2 detail separates good from great.** Comparing two 26-entry arrays per step is O(26·n), which is fine for lowercase letters. For an arbitrary alphabet, you need a running "number of mismatched characters" so each step is O(1). That's a general technique: **maintain an aggregate incrementally instead of recomputing it**.
- **Real-world echo:** the same rolling-count idea is used in bioinformatics (finding k-mers with a given composition), in plagiarism and spam detection (bag-of-words windows), and in log analysis (does any 1-minute window contain exactly this mix of events?).

**At SDE-2 level, they expect you to:** reach O(n) with count arrays quickly, handle `len(s1) > len(s2)` and the first window correctly, and explain how to avoid the alphabet-size factor.

## The key idea

Two strings are permutations of each other if and only if every character has the same count in both. So:

1. Count characters in `s1`.
2. Slide a window of length `len(s1)` over `s2`, keeping the window's counts.
3. When the counts match, you've found a permutation.

To avoid comparing whole tables, track the difference and a single counter:

```text
 diff[c]  = count of c in s1  −  count of c in the window
 wrong    = number of characters c with diff[c] ≠ 0
 match    ⇔ wrong === 0

 s1 = "ab", s2 = "eidbaooo"
 window "ei": diff a=1 b=1 e=-1 i=-1  wrong=4
 window "id": e back to 0 (wrong 3), d=-1 (wrong 4)
 window "db": i→0, b→0               wrong=2
 window "ba": d→0, a→0               wrong=0  ✓
```

Each step changes exactly two entries, and each change updates `wrong` in O(1): if an entry goes from 0 to non-zero, `wrong++`; from non-zero to 0, `wrong--`.

## How to recognise this pattern

- "Does `s` contain an anagram / permutation / rearrangement of `p`?" or "find all anagrams of `p` in `s`".
- The window size is **fixed** by the problem (the pattern length, or "every k consecutive elements").
- The property depends only on **counts** inside the window, not on order.

Other problems using the same idea: Find All Anagrams in a String (this L3), Maximum Sum of a Subarray of Size K, Repeated DNA Sequences (question 145), Minimum Window Substring (question 018, where the window is variable).

## Approaches

**Brute force 1: generate permutations of `s1`.** O(m! · n). Only mention it to dismiss it.

**Brute force 2: sort every window.** O(n · m log m). Sort `s1` once, then sort each window of `s2` and compare.

```text
key = sort(s1)
for i in 0..n-m: if sort(s2[i..i+m)) == key: return true
```

**Better: count arrays, compare per step.** Keep 26 counts for `s1` and for the window. Update two entries per step, compare 26 entries. O(26 · n). For lowercase letters this is the usual interview answer.

**Optimal: difference array plus a mismatch counter.** O(n + m) for any alphabet. Exactly what the L2 tests demand, since they use 20,000 different characters.

**How to talk through it in an interview:** "A permutation means equal character counts. So I slide a window of length len(s1) and keep counts. Comparing two count tables is O(alphabet) per step; I can avoid that by tracking how many characters currently have a different count. Each step changes two counts, so I update that number in O(1)."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Yes/no answer for lowercase letters | Count arrays and a fixed window. Handle `len(s1) > len(s2)` and empty `s1`. |
| L2 | Any characters, O(n + m), alphabet of 20,000 | A single `diff` table (a 65,536-entry `Int32Array` covers every UTF-16 code unit) plus the `wrong` counter. |
| L3 | All start indices | Same scan, but record every match instead of stopping at the first. The solution shares one `scanAnagrams` function with an `onMatch` callback that can ask to stop early. |

### Why one `diff` table instead of two count tables?

With two tables, you'd need to compare entries to know if the window matches. With the difference, "match" means "all zero", and the counter `wrong` tells you how many entries are non-zero without scanning. It also halves the memory. This pattern, keeping the aggregate you test against up to date on every change, is the same idea as maintaining a running sum instead of re-adding the window.

### Why the empty-pattern rule in L3?

The empty string is a permutation of itself, and it "appears" at every position, including after the last character. Returning `[0, 1, ..., s.length]` is the consistent answer, and it matches how `s.indexOf('', i)` behaves in JavaScript. The important thing in an interview is to **ask**, then pick a rule and make it explicit.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function scanAnagrams(s: string, p: string, onMatch: (start: number) => boolean | void): void {
  const m = p.length, n = s.length;
  if (m > n) return;
  const diff = new Int32Array(65536);
  let wrong = 0;
  const bump = (c: number, delta: number) => {
    const before = diff[c]!, after = before + delta;
    diff[c] = after;
    if (before === 0) wrong++;
    else if (after === 0) wrong--;
  };
  for (let i = 0; i < m; i++) { bump(p.charCodeAt(i), 1); bump(s.charCodeAt(i), -1); }
  if (wrong === 0 && onMatch(0) === true) return;
  for (let right = m; right < n; right++) {
    bump(s.charCodeAt(right), -1);       // enters
    bump(s.charCodeAt(right - m), 1);    // leaves
    if (wrong === 0 && onMatch(right - m + 1) === true) return;
  }
}
```

Note the `bump` logic: `before === 0` means this character was correct and is now wrong (a non-zero delta always changes the value). `after === 0` means it was wrong and is now correct.

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `checkInclusion` | O(m + n) | O(σ): a fixed 64K-entry table (σ = alphabet size) |
| `findAnagrams` | O(m + n) | O(σ), plus the output |
| For comparison: count arrays compared per step | O(σ · n) | O(σ) |

## Common mistakes

1. **Checking only the windows after the first.** The first full window (starting at 0) must be checked before the loop slides.
2. **Off-by-one on the outgoing character.** When `right` enters, the one leaving is at `right - m`, and the new window starts at `right - m + 1`.
3. **Checking that the same letters appear, but not their counts.** `"aab"` is not a permutation of `"abb"`.
4. **Allocating a new count table or a sorted string per window.** That's the O(n · m) brute force in disguise.
5. **Using `charCodeAt(i) - 97` for any alphabet.** Uppercase, digits and symbols then index negative or out of range. L2 tests catch this.
6. **Getting the `wrong` update wrong** by checking only `after === 0`, and forgetting the case where a correct entry becomes incorrect.
7. **In L3, stopping at the first match**, or reporting indices in the wrong order.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | Including a match that ends at the last character (`'dcda'`). |
| empty and too-long `s1` | The two boundary rules from the README. |
| counts, not just letters | `'aab'` vs `'abbab'` (mistake 3). |
| matches at the start and end | The first window and the last window (mistakes 1 and 2). |
| L1 brute-force comparison | 800 seeded random pairs against "sort every window". |
| case-sensitive, any characters | Uppercase, digits, symbols, CJK (mistake 5). |
| mixed-alphabet brute force | Random strings over `a`, `A`, `1`, space and `#`. |
| 50,000-character pattern, 20,000-letter alphabet | Per-step table comparison or sorting can't finish. |
| large input with no match | The worst case: the scan runs to the end. |
| L3 examples, empty and too-long patterns | Overlapping matches and the empty-pattern rule. |
| all-equal strings | Every overlapping window is reported (mistake 7). |
| L3 brute-force comparison | The full list of indices in order. |
| 200,000 characters, every window matches | O(n) and a large output. |

## How to test

```bash
cd practice/dsa
npm test -- 017
npx vitest 017                  # watch mode
npx vitest run 017 -t "L2"      # one level
npm run test:solution -- 017
```

## Follow-up questions to expect

- **"`s2` is a stream that never ends."** The scan is already streaming: keep the last `m` characters in a ring buffer (a fixed-size circular array) so you know which character leaves, and keep `diff` and `wrong`. Memory is O(m + σ).
- **"Many patterns against the same text."** Group patterns by length. For each length L, slide one window and keep a hash of its count vector (for example, a sum of random 64-bit values per character, updated in O(1) as characters enter and leave). Compare against a set of pattern hashes, then verify candidates exactly. This is the Rabin-Karp idea applied to multisets.
- **"Allow up to k mismatched characters."** "Mismatched" needs a definition: for example, the total absolute difference in counts is at most 2k. Track `sum |diff[c]|` incrementally (each bump changes it by ±1) instead of the `wrong` counter.
- **"Case-insensitive, or ignoring spaces."** Normalise characters before counting (lowercase, skip spaces). With skipping, the window is no longer fixed in raw characters, so define the window over the normalised sequence and keep a map from normalised positions back to original ones.
- **"How much memory does the 64K table cost, and when would you use a Map?"** 256 KB per call. For short strings or rare calls, a `Map` uses less memory and costs a hash per update. For hot paths over large inputs, a fixed table is faster. Mention both and pick based on the alphabet.
