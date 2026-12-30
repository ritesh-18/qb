# 018 · Minimum Window Substring

**Topic:** variable-size sliding window, frequency counting · **Asked at:** Meta, Google, Amazon, LinkedIn, Airbnb

Find the shortest part of a string `s` that contains every character of `t` (with repeats). This is the "hard" sliding-window problem: grow the window until it's valid, then shrink it as far as it stays valid. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 018                  # your code
npm run test:solution -- 018     # the reference solution
```

---

## L1 · The smallest covering window

```ts
export function minWindow(s: string, t: string): string;
```

- Return the shortest substring of `s` that contains every character of `t`, **counting duplicates**: if `t` has two `'a'`s, the window needs at least two `'a'`s. The window may contain extra characters.
- Characters are UTF-16 code units, compared case-sensitively.
- If several windows have the minimum length, return the **leftmost** one.
- Return `''` if no window exists, or if `t` is empty.

```ts
minWindow('ADOBECODEBANC', 'ABC'); // 'BANC'
minWindow('a', 'a');               // 'a'
minWindow('a', 'aa');              // ''   (only one 'a' available)
```

## L2 · O(len(s) + len(t))

- `minWindow` must run in **O(len(s) + len(t))** time.
- The tests use `s` of 200,000 characters and `t` of up to 50,000. Trying every start and extending until the window is valid is O(len(s)²) and won't finish. Comparing two full count tables at every step is O(len(s) × alphabet) and is also too slow on a large alphabet.
- Hint: keep a counter of how many characters of `t` are still missing from the window.

## L3 · Minimum window subsequence

```ts
export function minWindowSubsequence(s: string, t: string): string;
```

- Now **order matters**. Return the shortest substring `w` of `s` such that `t` is a **subsequence** of `w`: the characters of `t` appear in `w` in the same order, not necessarily next to each other.
- Ties: the leftmost window. Return `''` if there is none, or if `t` is empty.
- Strings in the tests are up to 20,000 characters for `s` and 100 for `t`, so O(len(s) × len(t)) is fine.

```ts
minWindowSubsequence('abcdebdde', 'bde'); // 'bcde'  ('bdde' is the same length but further right)
minWindowSubsequence('abc', 'ac');        // 'abc'
minWindowSubsequence('abc', 'ca');        // ''
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
