# 011 · Valid Palindrome

**Topic:** two pointers, strings · **Asked at:** a common warm-up at Meta, Microsoft, Amazon and many Indian product companies

Decide whether a string reads the same forwards and backwards. The first level is a warm-up. The later levels add the follow-ups interviewers actually use to separate candidates: "what if you may delete one character?" and "what if you may delete k?". Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 011                  # your code
npm run test:solution -- 011     # the reference solution
```

---

## L1 · Palindrome, ignoring punctuation and case

```ts
export function isPalindrome(s: string): boolean;
```

- Only the ASCII letters `a-z`, `A-Z` and the digits `0-9` count. Every other character (spaces, punctuation, emoji, accented letters) is skipped.
- Letters compare case-insensitively. Digits compare as themselves, so `'0'` and `'P'` are different.
- A string with no letters or digits (including `''`) is a palindrome.
- Use O(1) extra space: walk two indexes towards each other. Don't build a cleaned copy of the string.

```ts
isPalindrome('A man, a plan, a canal: Panama'); // true
isPalindrome('race a car');                     // false
isPalindrome(' .,!');                           // true  (nothing to compare)
isPalindrome('0P');                             // false
```

## L2 · Palindrome after deleting at most one character

```ts
export function validPalindromeWithOneDeletion(s: string): boolean;
```

- Here **every** character counts, and comparison is case-sensitive (`'a'` is not `'A'`). There is no cleaning step.
- Return `true` if `s` is already a palindrome, or becomes one after deleting exactly one character.
- **O(n) time.** The tests use strings of 200,000 characters. Trying every possible deletion and re-checking is O(n²) and will time out.

```ts
validPalindromeWithOneDeletion('aba');  // true  (already a palindrome)
validPalindromeWithOneDeletion('abca'); // true  (delete 'b' or 'c')
validPalindromeWithOneDeletion('abc');  // false
```

## L3 · At most k deletions

```ts
export function minDeletionsToPalindrome(s: string): number;
export function isKPalindrome(s: string, k: number): boolean;
```

- `minDeletionsToPalindrome(s)` returns the fewest characters you must delete (from anywhere) so that what remains is a palindrome. Same rules as L2: every character counts, case-sensitive. `''` needs 0.
- `isKPalindrome(s, k)` returns `true` if at most `k` deletions are enough.
- `k` must be a non-negative integer, or `isKPalindrome` throws a `RangeError`.
- Strings in the tests are at most 2,000 characters, so O(n²) time is fine. Aim for O(n) extra space.

```ts
minDeletionsToPalindrome('abcdeca'); // 2  (delete 'b' and 'e' → 'acdca')
isKPalindrome('abcdeca', 2);         // true
isKPalindrome('abcdeca', 1);         // false
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
