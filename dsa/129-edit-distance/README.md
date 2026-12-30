# 129 · Edit Distance

**Topic:** 2-D dynamic programming on strings (Levenshtein distance) · **Asked at:** Google, Amazon, Microsoft, LinkedIn, Uber; behind every spell checker and fuzzy search

Turn one string into another using three operations, each costing 1: **insert** a character, **delete** a character, or **replace** one character with another. What is the fewest operations needed? Then handle long strings and a fast "is it within k?" check, and finally print the edits. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 129                # your code
npm run test:solution -- 129   # the reference solution
```

---

## L1 · The edit distance

```ts
export function minDistance(a: string, b: string): number;
```

- Return the minimum number of single-character inserts, deletes and replaces that turn `a` into `b`.
- Characters are compared exactly (case-sensitive, UTF-16 code units). Either string may be empty.

```ts
minDistance('horse', 'ros');          // 3: replace h→r, delete r, delete e
minDistance('intention', 'execution'); // 5
minDistance('', 'abc');               // 3
```

## L2 · Long strings, and "is it within k?"

```ts
export function withinDistance(a: string, b: string, k: number): boolean;
```

- `minDistance` must handle two **5000-character** strings well under 1.5 s, using **O(min(m, n)) extra memory** (two rows, sized by the shorter string).
- `withinDistance` returns `true` exactly when `minDistance(a, b) <= k`. It must handle **100,000-character** strings with small `k` (like 20) quickly, which the full O(m·n) table can't do. Aim for O((m + n) · k) time: only cells near the diagonal can be on a path that costs at most `k`.
- Throw a `RangeError` if `k` is not a non-negative integer.

```ts
withinDistance('kitten', 'sitting', 3); // true
withinDistance('kitten', 'sitting', 2); // false
withinDistance('a', 'abcdef', 4);       // false: the length gap alone is 5
```

## L3 · The edit script

```ts
export type EditOp =
  | { type: 'keep'; char: string }
  | { type: 'replace'; from: string; to: string }
  | { type: 'delete'; char: string }
  | { type: 'insert'; char: string };

export function editScript(a: string, b: string): EditOp[];
```

- Return a list of operations that, read in order from left to right, turns `a` into `b`:
  - `keep` and `replace` consume one character of `a` and output one character of `b`; `delete` consumes one character of `a`; `insert` outputs one character of `b`.
  - The consumed characters (`keep.char`, `replace.from`, `delete.char`) must spell `a`, and the outputs (`keep.char`, `replace.to`, `insert.char`) must spell `b`.
- The number of non-`keep` operations must equal `minDistance(a, b)`. If several scripts are optimal, any is accepted.
- Inputs up to 2000 characters each.

```ts
editScript('ab', 'xb');
// [ { type: 'replace', from: 'a', to: 'x' }, { type: 'keep', char: 'b' } ]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
