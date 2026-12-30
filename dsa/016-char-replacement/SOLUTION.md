# 016 · Longest Repeating Character Replacement: Solution and analysis

## Why interviewers ask this

- **It tests whether you can turn a vague rule into a window condition.** "Can this substring become all one letter with k changes?" sounds like it needs search. It's really one inequality: `windowLength − countOfMostCommonLetter ≤ k`. Finding that reformulation is the core skill.
- **It has a famous subtle trick.** The optimal solution never decreases `maxFreq`, even when the window slides past letters. It looks like a bug, and interviewers enjoy asking "is that stale value safe?" A strong answer explains why it is.
- **It's a template problem.** Max Consecutive Ones III (question 020), "maximise the confusion of an exam", and "longest subarray of 1s after deleting one element" are all this problem with a smaller alphabet.

**At SDE-2 level, they expect you to:** derive the window condition, write the O(26·n) or O(n) solution, and explain either the exact version (recompute the max over 26 counts) or the non-decreasing `maxFreq` trick with a correct justification.

## The key idea

In any window, the cheapest way to make it uniform is to keep its most common letter and replace everything else:

```text
 window = "AABAB"      counts: A=3, B=2
 replacements needed = 5 − 3 = 2
 valid if 2 ≤ k
```

So slide a window across `s`: extend `right`, and if `length − maxFreq > k`, move `left` forward by one.

**The trick: the window never shrinks.** We only care about finding a window *longer* than the best one so far. So when the window becomes invalid, we slide it (move both ends by one) instead of shrinking it. Its size stays at the best size seen. And `maxFreq` can stay at its historical maximum, because a longer valid window needs some letter to appear more than `maxFreq` times. Until that happens, the window just slides along at its current size.

```text
 s = "AABABBA", k = 1
 right  window    maxFreq  len−maxFreq  action
   0    A           1        0          grow
   1    AA          2        0          grow
   2    AAB         2        1          grow
   3    AABA        3        1          grow (len 4)
   4    AABAB       3        2 > 1      slide: drop s[0] → "ABAB"
   5    ABABB       3        2 > 1      slide: drop s[1] → "BABB" (B=3)
   6    BABBA       3        2 > 1      slide: drop s[2] → "ABBA"
 answer = final window size = 7 − left = 7 − 3 = 4
```

At the end, the window's size is the best size ever reached, so the answer is `n − left`.

## How to recognise this pattern

- "Longest substring/subarray where you may **change, flip or delete up to k** elements."
- The validity check depends on **counts inside the window**, and it is monotonic: shrinking a valid window keeps it valid.
- The alphabet is small (26 letters, or 0/1), so counts fit in a fixed array.

Other problems using the same idea: Max Consecutive Ones III (question 020), Longest Substring with At Most K Distinct Characters (question 015 L3), Maximize the Confusion of an Exam, Frequency of the Most Frequent Element.

## Approaches

**Brute force: every substring.** For each start, extend the end and keep 26 counts. O(n² · 26) or O(n²) with a running max. At 200,000 characters, that's tens of billions of steps.

**Better: binary search on the answer.** "Is there a valid window of length L?" can be checked in O(26·n) with a fixed-size sliding window, and validity is monotonic in L. So binary search L: O(26·n·log n). It's correct, but not the expected answer.

**Optimal, version 1: exact window, recompute the max.** Shrink while `length − max(count) > k`, computing `max(count)` over 26 entries each time. O(26·n) = O(n). Easy to justify.

```text
for right: count[s[right]]++
  while (right−left+1) − max(count) > k: count[s[left]]--, left++
  best = max(best, right−left+1)
```

**Optimal, version 2: non-shrinking window with a stale `maxFreq`.** O(n). Shown above.

**How to talk through it in an interview:** "A window can be made uniform if its length minus its top letter count is at most k. That condition only gets harder as the window grows, so a sliding window works. I'll write the version that recomputes the max over 26 counts; it's O(26n). If you want, I can then drop the 26 factor by never decreasing maxFreq, because only a higher maxFreq can produce a longer answer."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Longest length, `k` validated | Any correct window. |
| L2 | O(n), O(1) space, 200,000 characters | 26-entry count array. Either exact max over 26 counts or the non-decreasing `maxFreq` trick. |
| L3 | Report the leftmost best window and its letter | The stale-`maxFreq` window doesn't track exact windows, so it can't tell you *where* the best one is. Use the exact version: one pass per target letter, tracking "others in the window", then pick the most frequent letter of the winning window. |

### Why the stale `maxFreq` is safe for the length but not for L3

With a stale `maxFreq`, the current window may actually be invalid while it slides. That's fine for the *length*, because its size equals the best valid size found earlier. But the window's position at the end isn't necessarily a valid window, so L3, which must return a real window, needs exact bookkeeping. This is a good point to raise in an interview: optimisations that keep the answer correct can lose information you need for follow-ups.

### Why per-letter passes for L3?

For a fixed target letter t, the rule "at most k characters that aren't t" is a simple count, and the minimal `left` for each `right` is exact. The first window that reaches the maximum length for t is also the leftmost one for t. Taking the smallest start across letters gives the leftmost window overall. 26 passes keep it O(n).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function characterReplacement(s: string, k: number): number {
  checkK(k);
  const count = new Int32Array(26);
  let left = 0, maxFreq = 0;
  for (let right = 0; right < s.length; right++) {
    const c = s.charCodeAt(right) - 65;
    count[c]!++;
    maxFreq = Math.max(maxFreq, count[c]!);
    if (right - left + 1 - maxFreq > k) {   // slide, don't shrink
      count[s.charCodeAt(left) - 65]!--;
      left++;
    }
  }
  return s.length - left;
}

// L3, for each target letter t:
for (let right = 0; right < s.length; right++) {
  if (s.charCodeAt(right) - 65 !== t) others++;
  while (others > k) { if (s.charCodeAt(left) - 65 !== t) others--; left++; }
  const len = right - left + 1;
  if (len > bestLen || (len === bestLen && left < bestStart)) { bestLen = len; bestStart = left; }
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `characterReplacement` | O(n) | O(26) = O(1) |
| `characterReplacementWindow` | O(26·n) = O(n) | O(26) = O(1), plus the result |

## Common mistakes

1. **Using the number of distinct letters instead of the top count.** The condition is about how many characters must change, which is `length − maxFreq`.
2. **Decreasing `maxFreq` by scanning when the window slides, but only sometimes.** Either recompute the true max every time, or never decrease it. A half-way version is usually wrong.
3. **Returning `best` without updating it** in the sliding version. Either track `best` or return `n − left`; both work if done consistently.
4. **Forgetting that the answer can't exceed `n`.** With `k ≥ n` the whole string works, and nothing more.
5. **Using a `Map` and `Math.max(...map.values())` inside the loop.** It works but allocates on every step. A 26-entry array is simpler and faster.
6. **In L3, reporting the final sliding window** of the stale-`maxFreq` version as "the best window". It may not be valid.
7. **In L3, picking the letter by first appearance** instead of by count. The rule is "most frequent, then alphabetical".

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | `"ABAB"` with k = 2 and `"AABABBA"` with k = 1. |
| empty, single, all equal | Boundaries. |
| large k | The answer is capped at n (mistake 4). |
| invalid k | `RangeError`. |
| L1 brute-force comparison | 600 seeded random strings over a small alphabet. |
| k = 0 equals the longest run | A simple property with an independent reference. |
| 26-letter brute force | Many letters with low counts, which stress `maxFreq` handling (mistake 2). |
| 200,000 characters, random and `"AB"` repeated | O(n), with an exact known answer for the alternating string. |
| L3 examples and tie-breaks | Leftmost window, then most frequent letter, then alphabetical (mistake 7). |
| L3 empty and invalid k | `null` and `RangeError`. |
| L3 brute-force comparison | The full object, not just the length (mistake 6). |
| L3 200,000 characters | A long block of `'C'` in the middle must be found at the right position. |

## How to test

```bash
cd practice/dsa
npm test -- 016
npx vitest 016                  # watch mode
npx vitest run 016 -t "L2"      # one level
npm run test:solution -- 016
```

## Follow-up questions to expect

- **"Any Unicode characters, not just A to Z."** Replace the 26-entry array with a `Map`. The stale-`maxFreq` version still works in O(n). The exact version can't loop over "all letters" any more, so you'd keep a count-of-counts structure (how many letters have each frequency) to know the current max in O(1).
- **"Each replacement has a different cost per letter."** The window condition becomes "total cost of changing the non-target characters ≤ budget". For a fixed target letter, that's a sum over the window, still monotonic, so the per-letter window still works: O(σ·n).
- **"Answer for many values of k."** For each target letter, the positions of the other letters define the answer for every k: the best window for k covers k + 1 gaps. Precompute per letter and answer each query in O(26) after O(26·n) preprocessing, or binary search if k values are sorted.
- **"Why is the non-decreasing `maxFreq` correct?"** The window size only grows when `length − maxFreq ≤ k` with the incremented length. With a stale (too high) `maxFreq` the window keeps its size but never grows wrongly: growth needs `maxFreq` to rise, and `maxFreq` only rises when a letter's real count in the current window exceeds the old value, which means the current window really is valid.
- **"Where does this appear in practice?"** Error-tolerant matching: the longest stretch of a DNA read, log or sensor signal that matches a single value with at most k errors. The same "at most k exceptions in a window" idea powers simple anomaly detection.
