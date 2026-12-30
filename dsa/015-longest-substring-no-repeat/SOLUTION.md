# 015 · Longest Substring Without Repeating Characters: Solution and analysis

## Why interviewers ask this

- **It's the canonical variable-size sliding window.** A window is a range `[left, right]` that moves across the input. You extend `right` one step at a time and move `left` forward only when the window breaks a rule. Once you can write this one cleanly, a dozen other problems (questions 016 to 020) follow the same template.
- **It hides one classic bug.** With the "jump `left` to the last occurrence + 1" trick, forgetting to keep `left` from moving backwards breaks on `"abba"`. Interviewers love that input.
- **It has natural follow-ups.** "Return the substring", "at most k distinct", "at most 2 distinct" (Fruit Into Baskets) all reuse the template with a different rule.
- **Real-world echo:** the same window logic shows up in rate limiting ("no more than N distinct IPs in a window"), deduplicating event streams, and detecting repeated tokens in a session.

**At SDE-2 level, they expect you to:** reach O(n) without hints, explain why each character enters and leaves the window at most once, handle `"abba"`, and adapt the template to "at most k distinct" on the spot.

## The key idea

Keep a window with no repeated characters. Move `right` forward. If `s[right]` is already in the window, move `left` to just past its previous position.

```text
 s = "abcabcbb"
      [a]           left=0 right=0  len 1
      [a b]                         len 2
      [a b c]                       len 3  ← best
       a[b c a]     'a' seen at 0 ≥ left → left = 1
       a b[c a b]   'b' seen at 1 ≥ left → left = 2
       ...
```

Remember the last index of every character. Then the jump is O(1):

```text
 if lastSeen[c] >= left: left = lastSeen[c] + 1
 lastSeen[c] = right
```

The `>= left` check matters. In `"abba"`, when the last `'a'` arrives, `lastSeen['a'] = 0`, but `left` is already 2 (because of the second `'b'`). Jumping to 1 would move `left` backwards and let the window contain `"bba"`.

## How to recognise this pattern

- The question asks for the **longest or shortest contiguous** substring or subarray that satisfies a rule.
- The rule is **monotonic**: if a window breaks it, every bigger window containing it breaks it too (adding characters can't remove a repeat). That's what makes "shrink from the left" correct.
- Words like "substring", "subarray", "consecutive", "window", "at most k".

Other problems using the same idea: Longest Repeating Character Replacement (question 016), Minimum Window Substring (question 018), Max Consecutive Ones III (question 020), Fruit Into Baskets (at most 2 distinct).

## Approaches

**Brute force: check every substring.** O(n³) if you check each substring for repeats from scratch, O(n²) if you extend from each start with a set.

```text
for i: seen = {}; for j from i: if s[j] in seen: break; seen.add(s[j]); best = max(best, j-i+1)
```

The O(n²) version is really O(n × alphabet), because a repeat appears within `alphabet + 1` steps. That's why L2's test uses tens of thousands of distinct characters.

**Better: sliding window with a set.** Extend `right`. While `s[right]` is in the set, remove `s[left]` and move `left`. Each character is added once and removed once: O(n) total.

**Optimal (same O(n), fewer steps): last-index map.** Jump `left` straight past the previous copy instead of removing one character at a time. Same complexity, simpler loop, and it's what most interviewers expect to see.

**How to talk through it in an interview:** "Brute force tries every start. But when I find a repeat at `right`, I don't need to restart from `left + 1`; everything between `left` and the previous copy can't start a longer answer either. So I keep a window and only move each end forward. Each index enters and leaves once, so it's O(n)."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Longest length | Window plus a set, or a last-index table. |
| L2 | O(n) for any alphabet; return the leftmost substring | Last-index table indexed by char code (`Int32Array(65536)`). Track `bestStart`, updating only on a strictly longer window, which keeps the leftmost. |
| L3 | At most k distinct | The rule changes from "no repeats" to "distinct count ≤ k". Use a count map and shrink while `map.size > k`. The jump trick no longer applies, because leaving a character type requires removing all its copies. |

### Why an `Int32Array(65536)` instead of a `Map`?

A UTF-16 code unit is 0 to 65535, so a fixed table covers every possible character with O(1) access and no hashing. It costs 256 KB, which is fine. In an interview, a `Map<string, number>` is equally acceptable and easier to read; mention the array as an optimisation if the alphabet is known (for example `new Array(128)` for ASCII).

### Why the leftmost tie-break comes for free

Windows are discovered in order of their right end. Updating only when `len > bestLen` (strictly greater) means the first window that reaches the maximum length wins. For a fixed length, a window with a smaller right end has a smaller start, so it's the leftmost.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function longestUniqueWindow(s: string): [number, number] {
  const lastSeen = new Int32Array(65536).fill(-1);
  let left = 0, bestStart = 0, bestLen = 0;
  for (let right = 0; right < s.length; right++) {
    const c = s.charCodeAt(right);
    if (lastSeen[c]! >= left) left = lastSeen[c]! + 1;   // never move left backwards
    lastSeen[c] = right;
    if (right - left + 1 > bestLen) { bestLen = right - left + 1; bestStart = left; }
  }
  return [bestStart, bestLen];
}

export function longestWithAtMostKDistinct(s: string, k: number): number {
  // ...validate k...
  const count = new Map<number, number>();
  let left = 0, best = 0;
  for (let right = 0; right < s.length; right++) {
    const c = s.charCodeAt(right);
    count.set(c, (count.get(c) ?? 0) + 1);
    while (count.size > k) {
      const d = s.charCodeAt(left++);
      const n = count.get(d)! - 1;
      if (n === 0) count.delete(d); else count.set(d, n);
    }
    best = Math.max(best, right - left + 1);
  }
  return best;
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `lengthOfLongestSubstring` | O(n) | O(σ), where σ is the alphabet size (a fixed 64K table here) |
| `longestUniqueSubstring` | O(n) | O(σ), plus the returned string |
| `longestWithAtMostKDistinct` | O(n): each index enters and leaves once | O(min(k, σ)) for the count map |

## Common mistakes

1. **Moving `left` backwards** with `left = lastSeen[c] + 1` without checking `lastSeen[c] >= left`. Fails on `"abba"` and `"tmmzuxt"`.
2. **Updating the best length before fixing the window.** Compute the length only after `left` has been adjusted for the new character.
3. **Restarting from `left + 1` after a repeat** (the brute force in disguise), which is O(n²) in the worst case.
4. **Confusing substring with subsequence.** `"pwke"` isn't contiguous in `"pwwkew"`.
5. **Assuming only lowercase letters** and using `new Array(26)` with `c - 97`. Spaces, digits and capitals then index out of range.
6. **In L3, removing a character from the map when its count reaches 1 instead of 0**, or forgetting to delete zero-count keys, so `map.size` never shrinks.
7. **Using `>=` for the best update** in L2, which returns the rightmost longest window instead of the leftmost.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | `"abcabcbb"`, `"bbbbb"`, `"pwwkew"`. |
| empty, single, all distinct | Boundaries of the window. |
| spaces, symbols, case | Every code unit counts (mistake 5). |
| the `"abba"` trap | `left` must never move backwards (mistake 1). |
| L1 brute-force comparison | 1,000 seeded random strings. |
| leftmost substring | The tie-break rule (mistake 7). |
| L2 brute-force comparison | The returned substring, not just its length. |
| 200,000 characters, 50,000 distinct | O(n × alphabet) can't finish; O(n) can. |
| random text over 2,000 characters | The result really has no repeats, and both functions agree. |
| L3 examples, k = 0, large k, empty | Boundaries of the k rule. |
| L3 invalid k | `RangeError`. |
| L3 brute-force comparison | Every substring checked with a set. |
| L3 200,000 characters | O(n), with known answers for k = 500 and k = 1000. |

## How to test

```bash
cd practice/dsa
npm test -- 015
npx vitest 015                  # watch mode
npx vitest run 015 -t "L2"      # one level
npm run test:solution -- 015
```

## Follow-up questions to expect

- **"Handle emoji and other characters outside the basic plane."** Iterate by code point (`for (const ch of s)` or `codePointAt`) and use a `Map` keyed by code point. Then decide whether the answer's "length" is in code points or in user-visible characters (grapheme clusters, via `Intl.Segmenter`). Ask which the product needs.
- **"The input is a stream of events and you need the answer continuously."** The window algorithm is already online: it reads each character once, left to right. Keep `lastSeen` and `left`, and report `best` after each event. Memory is O(alphabet), independent of stream length.
- **"At most k repeats of each character, instead of no repeats."** Keep counts. When `count[s[right]] > k`, move `left` forward, decrementing counts, until it's back to `k`. Same template, different rule.
- **"Count the substrings with all distinct characters, instead of finding the longest."** For each `right`, every start from `left` to `right` works, so add `right - left + 1`. That's the standard "count windows ending here" trick, O(n).
- **"Exactly k distinct characters."** Compute `atMost(k) - atMost(k - 1)` when counting substrings, or track the window directly when looking for the longest. Interviewers like the `atMost` subtraction trick because it turns an awkward "exactly" condition into two easy "at most" ones.
