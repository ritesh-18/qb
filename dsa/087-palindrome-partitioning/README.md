# 087 · Palindrome Partitioning

**Topic:** backtracking, interval DP · **Asked at:** Amazon, Google, Microsoft, Adobe

Split a string into pieces so that every piece is a palindrome (reads the same forwards and backwards). First list every such split, then find the split with the fewest cuts, then a harder variant with a fixed number of pieces. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 087                  # your code
npm run test:solution -- 087     # the reference solution
```

**Input:** a string `s` of lowercase letters. **Constraints:** L1 strings are at most about 12 characters (the output is exponential). L2 strings are up to 2,000 characters. L3 strings are up to about 100 characters.

---

## L1 · List every palindrome partition

```ts
export function partition(s: string): string[][];
```

```ts
partition('aab'); // [['a', 'a', 'b'], ['aa', 'b']]
partition('aaa'); // [['a','a','a'], ['a','aa'], ['aa','a'], ['aaa']]
partition('');    // [[]]   one partition with no pieces
```

- Every piece must be a non-empty palindrome, and the pieces joined in order must equal `s`.
- **Order:** build the output by choosing the first piece from shortest to longest, and recursively the same for the rest of the string. That is the natural backtracking order shown above.
- The empty string has exactly one partition, the empty list.

## L2 · Minimum cuts

```ts
export function minCut(s: string): number;
```

- Return the smallest number of cuts so that every piece is a palindrome. A palindrome needs 0 cuts. The empty string needs 0.
- `minCut('aab')` is `1` (`aa | b`). `minCut('ab')` is `1`.
- **Must be O(n²) time.** The tests use strings of length 2,000 and expect all of them to finish well under 1.5 seconds. Listing partitions, or an O(n³) DP, is too slow.

## L3 · Exactly k palindromes, fewest changes

```ts
export function minChangesKPalindromes(s: string, k: number): number;
```

- You may change any characters of `s` to any other letters. Return the fewest changes so that `s` can be split into **exactly `k`** non-empty palindromic pieces.
- `minChangesKPalindromes('abc', 2)` is `1` (change `c` to `b`, giving `a | bb`). `minChangesKPalindromes('aabbc', 3)` is `0` (`aa | bb | c`).
- Throw a `RangeError` if `k` is not an integer, or `k < 1`, or `k > s.length`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
