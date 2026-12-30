# 115 · Palindromic Substrings: Solution and analysis

## Why interviewers ask this

- **It's the counting twin of question 114.** If you understood expand-around-centre for the longest palindrome, counting is a one-line change: add one for every successful expansion step. Interviewers ask it to check you understood *why* the technique works, not just memorised it.
- **It tests that you can count without double counting.** Each palindrome has exactly one centre, so iterating over centres counts each one exactly once. Being able to argue that is the core skill in all counting problems.
- **The follow-up (L3) is a real two-stage DP.** Minimum palindrome partitioning combines "which ranges are palindromes" with "best way to split a prefix". It's a step up and a good test of whether you can layer one DP on top of another.

**At SDE-2 level, they expect you to:** write the O(n²) / O(1) solution, prove it counts each palindrome once, and solve the min-cut follow-up in O(n²) with some guidance.

## The key idea

Every palindromic substring has exactly one centre: a character (odd length) or the gap between two characters (even length). There are `2n - 1` centres. From each centre, keep expanding while the ends match, and **each successful step is one new palindrome**:

```
s = "aaa"
centre 'a'(0):  "a"                         → 1
gap (0,1):      "aa"                        → 1
centre 'a'(1):  "a", "aaa"                  → 2
gap (1,2):      "aa"                        → 1
centre 'a'(2):  "a"                         → 1
                                     total  = 6
```

Expansion stops at the first mismatch, because if `s[l..r]` isn't a palindrome then no wider string with the same centre can be one either.

A neat way to loop over both kinds of centre in one loop: for `c` from `0` to `2n - 2`, start at `lo = c >> 1` and `hi = lo + (c & 1)`. Even `c` gives a character centre; odd `c` gives a gap.

## How to recognise this pattern

- "Count" or "list" palindromic substrings: centre expansion.
- Splitting a string into pieces that each satisfy a property, minimising pieces: a prefix DP, `best[i] = min over valid last pieces`.

Related problems: **Longest Palindromic Substring** (114), **Palindrome Partitioning** (list every split, backtracking), **Word Break** (119, the same prefix DP with a dictionary instead of a palindrome check), **Count Different Palindromic Subsequences**.

## Approaches

**1. Brute force: O(n³).** Check all `n(n+1)/2` substrings, each in O(n).

**2. DP table: O(n²) time and space.** `pal[i][j] = s[i] === s[j] && (j - i < 2 || pal[i+1][j-1])`, then count the `true` cells.

**3. Expand around centres: O(n²) time, O(1) space.** The L1/L2 answer.

**4. Manacher's algorithm: O(n).** It computes the radius of the largest palindrome at every centre; the count at a centre is its radius (in the original string). Summing gives the answer in linear time.

How to talk through it: "Each palindrome has one centre, so I'll iterate centres and expand. Every step that still matches is a palindrome I haven't counted yet. It's O(n²) in the worst case, like all `a`s, where there really are about n²/2 palindromes, so you can't do better by listing them. Manacher counts them without listing them, in O(n)."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Count every palindromic substring | Centre expansion, count each step. |
| L2 | 5,000 characters, O(1) space | One loop over `2n - 1` centres, two indices, one counter. |
| L3 | Fewest cuts | `pieces[i]` = fewest palindromes covering the first `i` characters. Every palindrome `s[l..r]` found by expansion offers `pieces[r + 1] = pieces[l] + 1`. |

### Why `pieces[l]` is ready when we need it (L3)

We read `pieces[l]` when we find a palindrome starting at `l`. That value depends on palindromes that *end* at `l - 1`. Any palindrome ending at `l - 1` has its centre at or before `l - 1`, and any palindrome starting at `l` has its centre at or after `l`. Since we visit centres left to right, every update to `pieces[l]` has happened already. This ordering argument lets us fold the palindrome check and the partition DP into one O(n²) pass with O(n) memory, instead of the usual O(n²) table.

### Why greedy fails for cuts

Taking the longest palindromic prefix each time seems reasonable, but on `"ababbab"` greedy takes `"aba"` and then needs three more cuts, while `"a" | "babbab"` needs one. You have to consider every last piece, which is what the DP does.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function countSubstrings(s: string): number {
  let count = 0;
  for (let c = 0; c < 2 * s.length - 1; c++) {
    let lo = c >> 1, hi = lo + (c & 1);
    while (lo >= 0 && hi < s.length && s[lo] === s[hi]) { count++; lo--; hi++; }
  }
  return count;
}

export function minPalindromeCuts(s: string): number {
  const n = s.length;
  if (n === 0) return 0;
  const pieces = new Int32Array(n + 1);
  for (let i = 1; i <= n; i++) pieces[i] = i;
  for (let c = 0; c < 2 * n - 1; c++) {
    let lo = c >> 1, hi = lo + (c & 1);
    while (lo >= 0 && hi < n && s[lo] === s[hi]) {
      pieces[hi + 1] = Math.min(pieces[hi + 1], pieces[lo] + 1);
      lo--; hi++;
    }
  }
  return pieces[n] - 1;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `countSubstrings` | O(n²) worst case, O(n + P) where P is the number of palindromes | O(1) |
| `minPalindromeCuts` | O(n²) | O(n) |

## Common mistakes

1. **Missing even-length palindromes.** `"abba"` must give 6, not 4.
2. **Counting distinct palindromes** instead of positions. `"aaa"` is 6, not 3.
3. **Returning a non-zero count for `''`.** Loops like `for (c = 0; c < 2n - 1; ...)` are fine, but code that always counts "the first character" breaks.
4. **Using `s.slice` and a reverse check inside the loops.** That's O(n³) and fails the 5,000-character tests.
5. **L3: returning pieces instead of cuts.** The answer is pieces minus one.
6. **L3: greedy longest prefix.** See `"ababbab"` above.
7. **L3: an O(n³) partition DP** that checks `isPalindrome(s.slice(j, i))` for every pair. Precompute (or fold in) the palindrome information.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| `abc`, `aaa`, `abba` | Odd and even centres (mistake 1). |
| empty and single | Base cases (mistake 3). |
| `aba`, `abab` | Counts by position, not distinct text (mistake 2). |
| case-sensitive | Exact comparison. |
| random strings vs brute force | Seeded comparison over small alphabets. |
| 5,000 equal / alternating | Worst cases. Exact expected counts are computed by formula. |
| 2,000 distinct characters | Every centre stops immediately: answer `n`. |
| cut examples and palindromes | Base cases and pieces vs cuts (mistake 5). |
| `ababbab` | Greedy fails (mistake 6). |
| random cuts vs brute force | Every split is tried by the reference. |
| 2,000-character cuts | O(n²), not O(n³) (mistake 7). |

## How to test

```bash
cd practice/dsa
npm test -- 115
npx vitest 115                  # watch mode
npx vitest run 115 -t "L2"      # one level
npm run test:solution -- 115
```

## Follow-up questions to expect

- **"Count in O(n)."** Manacher's algorithm gives the palindrome radius at every centre in O(n); sum them. Note this counts without listing, which is the only way to beat the number of palindromes itself.
- **"Count *distinct* palindromic substrings."** A palindromic tree (eertree) has one node per distinct palindrome and is built in O(n). A simpler O(n²) answer: expand from centres and add each palindrome's hash (or start/length into a rolling-hash set).
- **"List every way to split the string into palindromes."** Backtracking over cut positions, with a precomputed `pal[i][j]` table so each check is O(1). The output can be exponential (all `a`s has 2^(n-1) splits), so say that up front.
- **"Answer many queries: is `s[l..r]` a palindrome?"** Precompute Manacher radii once; then each query is O(1): check whether the centre's radius covers the range. Or use forward and reverse rolling hashes.
- **"Where would this appear in practice?"** Text-processing pipelines and bioinformatics, where reverse-complement palindromes in DNA mark places that enzymes cut. The prefix-partition DP is the same machinery used for splitting text into words (119) or splitting a stream into valid records.
