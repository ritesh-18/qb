# 018 · Minimum Window Substring: Solution and analysis

## Why interviewers ask this

- **It's the full sliding-window template in one problem.** Expand right until the window is valid, shrink left while it stays valid, record the answer, repeat. If you can write this cleanly, you can write any "shortest window that satisfies X" problem.
- **It tests O(1) validity checks.** The naive check ("does the window cover `t`?") compares two count tables. The expected solution keeps one number, `missing`, that says how many characters are still needed. Interviewers watch for that move.
- **Lots of edge cases.** Duplicates in `t`, characters of `t` absent from `s`, `t` longer than `s`, ties between equal-length windows. Clean handling shows maturity.
- **Real-world echo:** "smallest span of a document containing all the search terms" is how search engines pick snippets to show under a result. Log analysis uses the same idea to find the shortest time range in which every step of a workflow happened.

**At SDE-2 level, they expect you to:** reach the O(len(s) + len(t)) solution, explain the expand/shrink invariant, and get the duplicates and tie-breaking right. The subsequence variant (L3) is a common follow-up at senior loops; explaining the forward/backward scan is a strong signal.

## The key idea

Keep `need[c]`: how many more copies of `c` the window needs. Start with the counts from `t`. Keep `missing`: the total number of copies still needed.

```text
 s = "ADOBECODEBANC", t = "ABC"        need A=1 B=1 C=1, missing=3

 right=5:  [ADOBEC]ODEBANC     missing 0. s[left]='A' has need 0: can't shrink
           record "ADOBEC" (6), then give up 'A' → missing 1, left=1
 right=10: A[DOBECODEBA]NC     missing 0. Shrink past D, O, B (spare: need[B] = -1), E
           stop at C (need 0): "CODEBA" (6), not shorter. Give up 'C' → left=6
 right=12: ADOBEC[ODEBANC]     missing 0. Shrink past O, D, E; stop at B
           record "BANC" (4)  ← best
```

When a character enters the window: if `need[c] > 0`, it fills a gap, so `missing--`. Then `need[c]--` (it can go negative, which means "spare copies").

While shrinking: a character with `need[c] < 0` is spare, so it can leave safely. Stop at the first character with `need[c] === 0`: removing it would break validity.

After recording, remove that leftmost required character on purpose (`missing++`) so the search continues to the right for a possibly shorter window.

## How to recognise this pattern

- "Shortest (or longest) **contiguous** substring/subarray that contains / satisfies ...".
- Validity is **monotonic**: if a window is valid, any larger window containing it is also valid. That's what makes "shrink while valid" correct.
- The condition is about **counts**, so it can be tracked incrementally.

Other problems using the same idea: Longest Substring Without Repeating Characters (question 015), Permutation in String (question 017), Minimum Size Subarray Sum, Smallest Range Covering Elements from K Lists.

## Approaches

**Brute force: every substring.** O(n² · σ) or O(n³). Check each `s[i..j]` against `t`'s counts.

**Better: every start, extend until covered.** For each `i`, extend `j` until the window covers `t`. With running counts that's O(n²). The L2 tests (a single `'b'` in the middle of 200,000 `'a'`s) make this take billions of steps.

**Optimal: two pointers with `need` and `missing`.** O(len(s) + len(t)). Each index enters once and leaves once, and validity is checked in O(1).

```text
for right in s:
  if need[s[right]] > 0: missing--
  need[s[right]]--
  if missing == 0:
    while need[s[left]] < 0: need[s[left]]++, left++
    record [left, right]
    need[s[left]]++, missing++, left++
```

**How to talk through it in an interview:** "I'll grow a window to the right until it covers t, then shrink from the left as long as it still covers t, and record it. Validity is monotonic in window size, so I never need to move left backwards. To check validity in O(1), I keep a count of characters still missing."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Shortest covering window, duplicates count, leftmost tie | `need` table plus `missing`. Update the best only when strictly shorter, which keeps the leftmost. |
| L2 | O(len(s) + len(t)) on 200,000 characters with large alphabets | A 65,536-entry `Int32Array` for `need`. No table comparisons. Early return when `len(t) > len(s)`. |
| L3 | Order matters: `t` must be a subsequence | Counts no longer describe validity, so the count window breaks. Use forward/backward scanning: forward finds the earliest end, backward from that end finds the latest start. |

### Why the count window fails for L3

For subsequences, validity depends on order. `"ba"` contains the right counts for `t = "ab"` but not the right order. Also, shrinking a valid window doesn't preserve the "monotonic" structure in the same simple way: removing one character can break the match even if a later copy exists, because order matters.

### How the forward/backward scan works

```text
 s = "abcdebdde", t = "bde"
 forward from 0:  b(1) d(3) e(4)   → end = 4
 backward from 4: e(4) d(3) b(1)   → start = 1   window "bcde" (4)
 restart from start + 1 = 2:
 forward:  b(5) d(6) e(8)          → end = 8
 backward: e(8) d(7) b(5)          → start = 5   window "bdde" (4), not shorter → keep "bcde"
```

The backward scan finds the **latest** start for that end, which gives the shortest window ending there. Restarting at `start + 1` ensures every candidate start is considered. Each round costs O(window length), and the worst case is O(len(s) · len(t)). A DP solution (`dp[j]` = latest start such that `t[0..j]` is matched ending at the current position) has the same complexity and is worth mentioning.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function minWindow(s: string, t: string): string {
  if (t.length === 0 || t.length > s.length) return '';
  const need = new Int32Array(65536);
  for (let i = 0; i < t.length; i++) need[t.charCodeAt(i)]!++;
  let missing = t.length, left = 0, bestStart = 0, bestLen = Infinity;
  for (let right = 0; right < s.length; right++) {
    const c = s.charCodeAt(right);
    if (need[c]! > 0) missing--;
    need[c]!--;
    if (missing > 0) continue;
    while (need[s.charCodeAt(left)]! < 0) { need[s.charCodeAt(left)]!++; left++; }
    if (right - left + 1 < bestLen) { bestLen = right - left + 1; bestStart = left; }
    need[s.charCodeAt(left)]!++; missing++; left++;
  }
  return bestLen === Infinity ? '' : s.slice(bestStart, bestStart + bestLen);
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `minWindow` | O(len(s) + len(t)) | O(σ): a fixed 64K table (σ = alphabet size) |
| `minWindowSubsequence` | O(len(s) · len(t)) worst case | O(1) |

## Common mistakes

1. **Counting distinct characters instead of copies.** For `t = "aab"`, a window with one `'a'` isn't valid. Use `missing = t.length` and per-character counts.
2. **Decrementing `missing` for every character that's in `t`**, even after the window already has enough of it. Only decrement when `need[c] > 0` before the update.
3. **Shrinking past a required character.** Stop shrinking at the first `need[c] === 0`.
4. **Recording the window before shrinking.** You record a valid window that isn't minimal for its right end. It still passes some tests, but gives longer answers on others.
5. **Using `<=` when updating the best.** That returns the rightmost window among equals, not the leftmost.
6. **Comparing count maps at every step** (`Object.keys(needMap).every(...)`), which is O(σ) per step.
7. **In L3, reusing the count window.** It ignores order. `minWindowSubsequence('abc', 'ca')` must be `''`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | `"BANC"`. |
| tiny and impossible inputs | Not enough copies, missing characters, empty `s` or `t`. |
| duplicate characters in `t` | Copies, not distinct characters (mistakes 1 and 2). |
| case-sensitivity and leftmost tie | `'A'` is not `'a'`; ties go left (mistake 5). |
| L1 brute-force comparison | 600 seeded random pairs, shortest-then-leftmost reference. |
| a single `'b'` in 200,000 `'a'`s | The "every start" approach is O(n²) here. |
| large `t` over a 5,000-letter alphabet | O(σ) per step is too slow; the answer is a known slice of `s`. |
| large random input | The result covers `t`, and removing either end breaks it (it's minimal). |
| `t` often longer than windows | More random cases with many impossible answers. |
| L3 examples and order | `'ca'` is not found in `'abc'` (mistake 7). |
| L3 repeated characters | Subsequences with repeats. |
| L3 brute-force comparison | Shortest-then-leftmost reference using a subsequence check. |
| L3 20,000 × 100 | O(len(s) · len(t)) is fast; the result is minimal at both ends. |

## How to test

```bash
cd practice/dsa
npm test -- 018
npx vitest 018                  # watch mode
npx vitest run 018 -t "L2"      # one level
npm run test:solution -- 018
```

## Follow-up questions to expect

- **"`s` is huge, but `t` is tiny and `s` contains few characters from `t`."** First filter `s` into a list of `(index, char)` pairs for characters that appear in `t`, then run the window over that list, using the original indices for lengths. This is faster when most of `s` is irrelevant.
- **"Return all minimal windows, or the k shortest."** Every time the window is recorded, it's the shortest valid window ending at `right`. Collect all of them (O(n) candidates) and filter or sort. For "all of minimum length", keep a list and reset it when a shorter one appears.
- **"The text is a stream (for example, events) and you want the minimum window seen so far."** The algorithm only moves forward, so keep the window in a deque of recent items and update the best as you go. Memory is bounded by the current window, which can still be large if `t` is rare; mention that.
- **"Search terms are words, not characters."** Tokenise the document first, then run the same algorithm on the token array with a `Map<string, number>` for `need`. This is the snippet-selection problem from search engines.
- **"For L3, can you beat O(len(s) · len(t))?"** Precompute `next[i][c]`, the next position of character `c` at or after `i` (O(len(s) · σ) memory). Then from each start, jumping through `t` takes O(len(t)), but you only start where `s[i] === t[0]`. It's faster in practice when matches are sparse, but the worst case is similar. Saying "the DP is O(len(s) · len(t)) and that's typically accepted" is fine.
