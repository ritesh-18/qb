# 114 · Longest Palindromic Substring: Solution and analysis

## Why interviewers ask this

- **It has a clear ladder of solutions.** O(n³) brute force, O(n²) DP table, O(n²) expand-around-centre with O(1) space, and O(n) Manacher's algorithm. Interviewers can stop at whichever rung matches the level and see how far you climb on your own.
- **It tests careful index handling.** Odd and even palindromes, off-by-one at the ends, and the tie-break rule are where most bugs come from. Clean boundary code is a strong signal.
- **The subsequence follow-up (L3) checks whether you know the difference** between substring (contiguous) and subsequence (gaps allowed). They need different DPs. Confusing them is a common interview mistake.
- **Real use:** palindrome and "mirror" detection shows up in DNA sequence analysis (reverse-complement palindromes mark restriction sites) and in text tools. The bigger lesson is the "grow from a centre" idea, which also appears in interval and string algorithms.

**At SDE-2 level, they expect you to:** reach expand-around-centre without hints, handle both parities, explain why it's O(n²) worst case, and mention that Manacher's algorithm exists (you don't usually have to code it).

## The key idea

Every palindrome has a centre. Odd-length palindromes centre on a character; even-length ones centre between two characters. So there are `2n - 1` centres. From each one, grow outwards while the two ends match:

```
s = "forgeeksskeegfor"
              ↓↓  centre between s[7] and s[8] ('s','s')
        g e e k s s k e e g
        ←─────────┼─────────→  grows while the ends match
result: "geeksskeeg"
```

Growing from one centre costs at most O(n), so all centres cost O(n²) total, and we only store the best start and length.

## How to recognise this pattern

- "Longest/count palindromic substring(s)": think centres.
- Any property that is symmetric around a midpoint and stays true as you shrink inwards (if `s[l..r]` is a palindrome, so is `s[l+1..r-1]`).
- For **subsequences**, think interval DP: `dp[i][j]` over the range `i..j`, built from shorter ranges.

Related problems: **Palindromic Substrings** (115, the counting version), **Longest Palindromic Subsequence**, **Palindrome Partitioning II** (115's L3), **Shortest Palindrome** (KMP-based).

## Approaches

**1. Brute force: O(n³) time.** For every pair `(i, j)` check whether `s[i..j]` is a palindrome.

**2. DP table: O(n²) time, O(n²) space.**

```
pal[i][j] = s[i] == s[j] && (j - i < 2 || pal[i+1][j-1])
```

Fill by increasing length. Correct, but 5,000² booleans is 25 million entries.

**3. Expand around centre: O(n²) time, O(1) space.** For each of the `2n - 1` centres, grow while the ends match. This is L2, and the usual interview answer.

**4. Manacher's algorithm: O(n) time, O(n) space.** It reuses the mirror image of palindromes already found, so each character is expanded past at most once. Mention it; code it only if asked.

How to talk through it: "Brute force checks n² substrings at O(n) each. I notice that a palindrome is built from a smaller palindrome with matching ends, so instead of checking each substring separately I grow from each centre. There are 2n − 1 centres and each grows at most n/2 steps, so O(n²) time and constant space. Manacher gets it to linear if needed."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Correct longest substring, leftmost on ties | Expand around both kinds of centre; update only on a strictly longer palindrome. |
| L2 | 5,000 characters, O(1) space | Expansion uses two indices and two variables for the best answer. No table, no substring copies inside the loop. |
| L3 | Longest palindromic *subsequence* | Interval DP over `dp[i][j]`, then walk the table from the outside in to rebuild one answer. |

### Why the tie-break comes for free

Two palindromes of the same length that start at different positions have different centres, and the one that starts earlier has the earlier centre. We visit centres left to right and only replace the best on a *strictly* longer palindrome, so the first one found wins. (Odd and even palindromes can't have the same length, so the two kinds don't compete.)

### The subsequence recurrence

```
dp[i][j] = 1                                    if i == j
dp[i][j] = dp[i+1][j-1] + 2                      if s[i] == s[j]
dp[i][j] = max(dp[i+1][j], dp[i][j-1])           otherwise
```

If both ends match, use them both. If not, at least one end isn't in the answer, so drop whichever gives the better result. To rebuild the string, start at `(0, n-1)` and repeat the same choices, collecting the matched characters for the left half.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function longestPalindrome(s: string): string {
  let bestStart = 0;
  let bestLen = s.length > 0 ? 1 : 0;
  const expand = (lo: number, hi: number) => {
    while (lo >= 0 && hi < s.length && s.charCodeAt(lo) === s.charCodeAt(hi)) { lo--; hi++; }
    const len = hi - lo - 1;                 // stopped one past each end
    if (len > bestLen) { bestLen = len; bestStart = lo + 1; }
  };
  for (let i = 0; i < s.length; i++) {
    expand(i, i);       // odd
    expand(i, i + 1);   // even
  }
  return s.slice(bestStart, bestStart + bestLen);
}
```

For L3, the table is stored in one flat `Int32Array` of size `n * n` (index `i * n + j`), which is far faster and smaller than an array of arrays for `n = 2,000`.

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `longestPalindrome` (expand) | O(n²) worst case, close to O(n) on typical text | O(1) extra (plus the output) |
| `longestPalindromicSubsequence` | O(n²) | O(n²) for the table (O(n) if you only need the length) |

## Common mistakes

1. **Only handling odd lengths.** `"cbbd"` returns `"c"` instead of `"bb"`.
2. **Off-by-one after expansion.** The loop stops one step *past* each end, so the palindrome is `lo + 1 .. hi - 1`, with length `hi - lo - 1`.
3. **Building substrings inside the loop.** `s.slice` on every expansion turns O(n²) into O(n³) time and creates lots of garbage. Track indices and slice once at the end.
4. **Using `>=` when updating the best.** That returns the *last* longest palindrome, not the first.
5. **Reversing the string and using Longest Common Substring.** It fails on inputs like `"abacdfgdcaba"`, where `"abacd"` appears reversed elsewhere but isn't a palindrome. You must also check the indices line up.
6. **Mixing up substring and subsequence** in L3, or using `dp[i+1][j-1]` when `i + 1 > j - 1` without treating it as 0.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| `babad`, `cbbd`, `forgeeksskeegfor` | Odd, even, and the leftmost tie-break (mistakes 1, 4). |
| empty, one character, all distinct | Base cases. |
| all-equal and whole-string | Expansion reaches both ends of the string (mistake 2). |
| random strings vs brute force | Seeded comparison over small alphabets, where palindromes are common. |
| 5,000 `a`s and 5,000 alternating | The worst cases for expansion. O(n³) won't finish. |
| planted palindrome in random text | Finds a long answer far from the edges. |
| subsequence examples and random checks | The answer is a palindrome, a real subsequence, and of maximum length. |
| 2,000-character subsequence | The interval DP is O(n²), not exponential. |

## How to test

```bash
cd practice/dsa
npm test -- 114
npx vitest 114                  # watch mode
npx vitest run 114 -t "L2"      # one level
npm run test:solution -- 114
```

## Follow-up questions to expect

- **"Can you do it in O(n)?"** Manacher's algorithm. Insert a separator between characters (`a#b#a`) so every palindrome has odd length. Keep the rightmost palindrome found so far, `[C - R, C + R]`. For a new centre inside it, its radius is at least the mirror centre's radius (capped at the boundary), so you only expand beyond what's already known. Each character extends the right boundary at most once, giving O(n).
- **"How would you find the longest palindrome in a 1 GB file?"** Expansion needs random access around each centre, so stream in chunks that overlap by the length of the best palindrome found so far, or use Manacher, which processes left to right. For many queries over a fixed text, a suffix automaton or palindromic tree (eertree) indexes all palindromes in O(n).
- **"What's the minimum number of characters to insert to make the string a palindrome?"** `n - LPS(s)`, where LPS is the L3 length. Every character not in the longest palindromic subsequence needs a partner.
- **"Unicode?"** Comparing UTF-16 code units breaks for emoji and other characters outside the basic plane, which take two code units. Convert to an array of code points first (`[...s]`), or normalise the text if accents can be written in more than one way.
- **"Why does expand-around-centre run fast on normal text?"** Most centres stop expanding after one or two steps. The O(n²) worst case needs long runs of repeated or alternating characters, which is exactly what the L2 tests use.
