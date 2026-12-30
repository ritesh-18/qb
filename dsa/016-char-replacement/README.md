# 016 · Longest Repeating Character Replacement

**Topic:** sliding window, frequency counting · **Asked at:** Google, Amazon, Uber, Microsoft

You may change up to `k` characters of a string to any other uppercase letter. What's the longest run of one repeated letter you can make? The trick is to see that a window can be made uniform when "window length minus the count of its most common letter" is at most `k`. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 016                  # your code
npm run test:solution -- 016     # the reference solution
```

---

## L1 · The longest length

```ts
export function characterReplacement(s: string, k: number): number;
```

- `s` contains only uppercase letters `A` to `Z` (possibly empty).
- You may replace at most `k` characters, each with any uppercase letter.
- Return the length of the longest substring of identical letters you can get.
- `k` must be a non-negative integer, or throw a `RangeError`.

```ts
characterReplacement('ABAB', 2);     // 4  (replace both A's, or both B's)
characterReplacement('AABABBA', 1);  // 4  ('AABA' → 'AAAA')
characterReplacement('', 3);         // 0
```

## L2 · O(n)

- `characterReplacement` must run in **O(n)** time (O(26·n) counts as O(n)). The tests use 200,000 characters. Checking every substring is O(n²) and won't finish.
- Extra space must be O(1): a count array of 26 entries, not a map of positions.

## L3 · Which window, and which letter?

```ts
export interface ReplacementWindow {
  start: number;  // index of the first character of the window
  length: number; // same value characterReplacement returns
  letter: string; // the letter the window turns into
}
export function characterReplacementWindow(s: string, k: number): ReplacementWindow | null;
```

- Return the best window itself. If several windows have the maximum length, return the one with the **smallest `start`**.
- `letter` is the letter that appears **most often inside that window** (so the fewest replacements are needed). If letters tie, use the alphabetically smallest.
- Return `null` for an empty string. Same `RangeError` rule for `k`.
- O(n) time (O(26·n) is fine).

```ts
characterReplacementWindow('AABABBA', 1); // { start: 0, length: 4, letter: 'A' }
characterReplacementWindow('ABAB', 2);    // { start: 0, length: 4, letter: 'A' }  (A and B tie: 'A' wins)
characterReplacementWindow('BCCD', 0);    // { start: 1, length: 2, letter: 'C' }
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
