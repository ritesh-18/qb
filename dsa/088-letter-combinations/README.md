# 088 · Letter Combinations of a Phone Number

**Topic:** backtracking, counting, tries · **Asked at:** Amazon, Google, Meta, Uber, Microsoft

On an old phone keypad, each digit from 2 to 9 stands for three or four letters. Given a string of digits, produce every string of letters it could spell. Then find one combination by position without listing them all, and finally find which real dictionary words a number spells. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 088                  # your code
npm run test:solution -- 088     # the reference solution
```

**Given** in the starter (finished code, don't change it):

```ts
export const KEYPAD = { '2': 'abc', '3': 'def', '4': 'ghi', '5': 'jkl',
                        '6': 'mno', '7': 'pqrs', '8': 'tuv', '9': 'wxyz' };
```

**Constraints:** L1 inputs have at most about 8 digits. L2 inputs have up to 25 digits (`4^25 ≈ 1.1 × 10^15`, which is still an exact JavaScript integer). L3 inputs have up to about 12 digits and dictionaries of a few thousand words.

---

## L1 · Every combination

```ts
export function letterCombinations(digits: string): string[];
```

```ts
letterCombinations('23'); // ['ad','ae','af','bd','be','bf','cd','ce','cf']
letterCombinations('');   // []
letterCombinations('7');  // ['p','q','r','s']
```

- Return the combinations in **keypad order**: the first digit's letters change slowest and the last digit's letters change fastest, like a car's odometer. Because each digit's letters are already in alphabetical order, this is the same as sorted order.
- The empty string returns `[]` (no combinations, not `['']`).
- Throw a `RangeError` if any character is not one of `2` to `9`. That includes `0`, `1` and letters.

## L2 · Count, and the k-th combination, without listing

```ts
export function countLetterCombinations(digits: string): number;
export function letterCombinationAt(digits: string, k: number): string;
```

- `countLetterCombinations` returns how many strings `letterCombinations` would return (`0` for the empty string). Invalid digits throw a `RangeError`.
- `letterCombinationAt(digits, k)` returns the string at index `k` (0-based) of the L1 list, **without building the list**. It must work for 25 digits, where the list would have up to `10^15` entries.
- Throw a `RangeError` if `k` is not an integer, or is outside `0 .. count - 1`, or if `digits` is invalid. The empty string has no index 0, so it always throws.

## L3 · Which dictionary words does a number spell?

```ts
export function validWords(digits: string, dictionary: string[]): string[];
```

```ts
validWords('4663', ['good', 'home', 'gone', 'in', 'hood']); // ['gone','good','home','hood']
```

- Return every word in `dictionary` whose letters, typed on the keypad, give exactly `digits`. Return them **sorted and without duplicates**.
- Only lowercase `a` to `z` can match. A word with any other character (an uppercase letter, a hyphen) never matches, and it is not an error.
- The empty string returns `[]`. Invalid digits throw a `RangeError`.
- **Must not list every combination.** With 12 digits of `7` and `9` there are about 16.7 million combinations, and the test expects an answer well under 1.5 seconds. Put the dictionary words in a trie and walk the keypad letters and the trie together, so a dead prefix stops the search. (Encoding each dictionary word as digits is also fast; the SOLUTION compares both.)

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
