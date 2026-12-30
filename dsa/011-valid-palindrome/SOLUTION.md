# 011 · Valid Palindrome: Solution and analysis

## Why interviewers ask this

- **It's the cleanest introduction to two pointers.** One index starts at the left, one at the right, and they walk towards each other. Interviewers use it as a warm-up to see whether you write tidy loop conditions (`i < j`, not `i <= j` with off-by-one bugs) and handle "skip this character" cleanly.
- **The follow-ups are where the real signal is.** "Delete at most one character" (L2) catches people who greedily skip only one side. "Delete at most k" (L3) checks whether you can recognise when two pointers stop working and dynamic programming (DP: solving a problem by combining answers to smaller overlapping subproblems) is needed.
- **It shows up in real code.** Normalising user input before comparing it (case, punctuation, Unicode) is everyday backend work: search, deduplicating names, matching coupon codes. The rule "what counts as a character?" is a product decision, and good candidates ask about it.

**At SDE-2 level, they expect you to:** write L1 in a few minutes with O(1) extra space, get L2 right including the "try both sides" detail, and at least describe the L3 DP clearly, with its complexity.

## The key idea

A palindrome is symmetric, so compare the outermost pair, then move both ends inwards. If the outer pair matches, the answer depends only on the inside.

```text
 "A man, a plan, a canal: Panama"
  i→                          ←j
  'A' vs 'a'  → equal (case-insensitive), move both
  ' ' is not a letter → move i only
  ...
```

For L2, the first mismatch is the only interesting place:

```text
  s = "abca"
  i=0 'a' = j=3 'a'  → move in
  i=1 'b' ≠ j=2 'c'  → the deleted character must be s[1] or s[2]
                       check "c" (skip left) or "b" (skip right); either is a palindrome → true
```

Everything outside the mismatch already matched, so you never need to go back.

## How to recognise this pattern

- The problem talks about **symmetry** or comparing the **start and end** of a sequence (palindromes, reversing, "pairs from both ends").
- The input is **sorted** and you look for a pair with some property (Two Sum II, 3Sum in question 012).
- You're asked for **O(1) extra space** on an array or string: two indexes usually replace a copy.

Other problems using the same idea: Reverse String, Two Sum II (sorted input), Container With Most Water (question 013), Valid Palindrome II (this L2).

## Approaches

**Brute force (L1): clean, reverse, compare.** Build a lowercase copy with only letters and digits, reverse it, compare. O(n) time but O(n) extra space. Fine to mention, but the interviewer will ask "can you do it without the copy?"

```text
clean = s.filter(isAlnum).toLowerCase()
return clean == reverse(clean)
```

**Optimal (L1): two pointers in place.** O(n) time, O(1) space. Skip non-alphanumeric characters on each side, then compare lowercased characters.

**Brute force (L2): try every deletion.** For each i, build `s` without `s[i]` and test it. O(n²). On 200,000 characters that is tens of billions of steps.

**Optimal (L2): one mismatch, two checks.** Walk inwards. At the first mismatch, return `isPal(i+1, j) || isPal(i, j-1)`. Each check is O(n), so the whole thing is O(n).

**L3: when two pointers stop being enough.** With k deletions, each mismatch branches into two choices, and choices can stack. Branching naively is O(2^k · n). The clean answer is: the fewest deletions equals `n − LPS(s)`, where LPS is the **longest palindromic subsequence** (a subsequence keeps the order but may skip characters). LPS is a classic O(n²) DP.

**How to talk through it in an interview:** "The obvious version copies the string. I can avoid the copy with two pointers. For one deletion, the mismatch tells me exactly where the deleted character must be, so I only need two extra linear checks. For k deletions, the choices compound, so I'd switch to DP on the longest palindromic subsequence."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Skip non-alphanumerics, ignore case | Two pointers with character-code checks. No regex, no copy. |
| L2 | One deletion allowed, all characters count | At the first mismatch, branch once into two plain range checks. Never branch again. |
| L3 | k deletions | Reframe as `n − LPS`. Bottom-up DP over intervals, rolled into one array. |

### Why "try both sides" in L2?

A common wrong answer deletes the left character whenever there's a mismatch, or picks a side by peeking one character ahead. In `"ebcbbececabbacecbbcbe"`, skipping the left character at the first mismatch leads to a later mismatch, but skipping the right one works. Peeking ahead can't tell you which side is right because the evidence may be far away. Two O(n) checks are cheap, so just do both.

### Why the DP in L3 is `n − LPS`

Deleting characters until the rest is a palindrome is the same as choosing which characters to **keep**, where the kept characters form a palindrome. To delete as few as possible, keep as many as possible, which is the longest palindromic subsequence.

The recurrence on an interval `s[i..j]`:

```text
LPS(i, j) = 1                                   if i == j
          = LPS(i+1, j-1) + 2                   if s[i] == s[j]
          = max(LPS(i+1, j), LPS(i, j-1))       otherwise
```

Row `i` only reads row `i+1`, so one array of length n is enough. The variable `diag` remembers the old `dp[j-1]` before it's overwritten.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function isPalindrome(s: string): boolean {
  let i = 0, j = s.length - 1;
  while (i < j) {
    const a = s.charCodeAt(i), b = s.charCodeAt(j);
    if (!isAlnum(a)) { i++; continue; }
    if (!isAlnum(b)) { j--; continue; }
    if (toLower(a) !== toLower(b)) return false;
    i++; j--;
  }
  return true;
}

export function validPalindromeWithOneDeletion(s: string): boolean {
  let i = 0, j = s.length - 1;
  while (i < j) {
    if (s.charCodeAt(i) !== s.charCodeAt(j)) {
      return isPalindromeRange(s, i + 1, j) || isPalindromeRange(s, i, j - 1);
    }
    i++; j--;
  }
  return true;
}

export function minDeletionsToPalindrome(s: string): number {
  const n = s.length;
  if (n === 0) return 0;
  const dp = new Int32Array(n);
  for (let i = n - 1; i >= 0; i--) {
    dp[i] = 1;
    let diag = 0;
    for (let j = i + 1; j < n; j++) {
      const old = dp[j]!;
      dp[j] = s.charCodeAt(i) === s.charCodeAt(j) ? diag + 2 : Math.max(old, dp[j - 1]!);
      diag = old;
    }
  }
  return n - dp[n - 1]!;
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `isPalindrome` | O(n) | O(1) |
| `validPalindromeWithOneDeletion` | O(n): at most one full pass plus two range checks | O(1) |
| `minDeletionsToPalindrome`, `isKPalindrome` | O(n²) | O(n) with the rolled array (O(n²) with a full table) |

## Common mistakes

1. **Using `<=` instead of `<` in the loop.** When `i === j` it's the middle character, which always matches itself. `<=` is harmless here but often hides off-by-one thinking that breaks other two-pointer problems.
2. **Building a regex-cleaned copy and calling it O(1).** `s.replace(/[^a-z0-9]/gi, '')` allocates a new string. Say so if you use it.
3. **Treating digits as case-insensitive letters.** `'0P'` is not a palindrome. A sloppy `toLowerCase` on a mixed set is fine, but a hand-written lowercase that shifts every code by 32 breaks digits.
4. **In L2, only skipping one side**, or recursing with "one deletion left" on both sides at every mismatch without a cap, which degrades into exponential time.
5. **In L2, still cleaning punctuation.** L2's rules are different: every character counts and case matters. Read each level's spec.
6. **In L3, trying greedy two pointers with a deletion budget.** The greedy choice at each mismatch can be wrong, and branching on both sides costs O(2^k).
7. **Forgetting to validate `k`.** A negative `k` should be a `RangeError`, not silently `false`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | The core behaviour, including a false case. |
| empty and punctuation-only | Nothing to compare means "palindrome". Catches loops that index past the end. |
| digits and non-ASCII | Only ASCII letters and digits count, and digits don't fold case (mistake 3). |
| L1 brute-force comparison | 2,000 seeded random strings against a clean-and-reverse reference. |
| L2 basic and case-sensitive cases | L2 has different rules from L1 (mistake 5). |
| tries both sides | The well-known string where skipping the left side fails (mistake 4). |
| L2 brute-force comparison | Random near-palindromes against "try every deletion". |
| L2 200,000 characters | The O(n²) brute force can't finish in time. |
| L3 minimum deletions and boundary k | Checks `k` and `k − 1` around the true answer. |
| L3 invalid k | `RangeError`, not a silent answer (mistake 7). |
| L3 brute-force comparison | Every subset of kept characters on short strings. |
| L3 2,000 characters | O(n²) is fine; exponential branching is not. |

## How to test

```bash
cd practice/dsa
npm test -- 011
npx vitest 011                  # watch mode
npx vitest run 011 -t "L2"      # one level
npm run test:solution -- 011
```

## Follow-up questions to expect

- **"Make it Unicode-aware."** Iterate by code point (`for...of` or `codePointAt`), use `/\p{L}|\p{N}/u` to decide what counts, and fold case with `toLocaleLowerCase` or full Unicode case folding. Mention that some characters have several forms (`é` as one code point or `e` plus a combining accent), so normalise with `s.normalize('NFC')` first.
- **"The string is a 10 GB file."** Two pointers still work: read from both ends of the file with two buffered readers (seek to the end and read backwards in blocks). Memory stays O(block size).
- **"Check many substrings, like `isPalindrome(s, l, r)` for many queries."** Precompute forward and reverse polynomial hashes of `s` (a rolling hash, see question 145). Each query compares two hashes in O(1). Manacher's algorithm is the other option: O(n) preprocessing gives the longest palindrome centred at every position.
- **"For L3, return which characters to delete."** Keep the full O(n²) table instead of one row, then walk back from `(0, n-1)`: if the ends match keep both, otherwise move in the direction that kept the larger LPS and record the deleted index.
- **"What's the longest palindromic substring?"** That's contiguous, unlike LPS. Expand around each of the 2n−1 centres for O(n²) time and O(1) space (question 114), or Manacher's algorithm for O(n).
