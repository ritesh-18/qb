# 122 · Longest Common Subsequence

**Topic:** 2-D dynamic programming on two strings · **Asked at:** Amazon, Google, Microsoft, Adobe, Goldman Sachs; also the core of every `diff` tool

A **subsequence** of a string keeps some of its characters, in their original order, and drops the rest (`"ace"` is a subsequence of `"abcde"`; `"aec"` is not). Given two strings, find how long their longest shared subsequence is, then rebuild it, then use it to diff two files. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 122                # your code
npm run test:solution -- 122   # the reference solution
```

---

## L1 · Length of the longest common subsequence

```ts
export function lcsLength(a: string, b: string): number;
```

- Return the length of the longest string that is a subsequence of both `a` and `b`. Characters are compared exactly (case-sensitive, by UTF-16 code unit).
- Either string may be empty; the answer is then 0.

```ts
lcsLength('abcde', 'ace');      // 3  ("ace")
lcsLength('abc', 'def');        // 0
lcsLength('AGGTAB', 'GXTXAYB'); // 4  ("GTAB")
```

## L2 · Fast and memory-light

Same function, harder limits:

- Strings can each be **5000 characters** (two of them must finish well under 1.5 s), or one can be **400,000 characters** while the other is short.
- Use O(m·n) time and only **O(min(m, n)) extra memory**. A full `(m+1) x (n+1)` table of a 400,000 x 4 problem is fine, but you should not need it: keep two rows sized by the shorter string.

## L3 · Rebuild the subsequence, then diff two files

```ts
export type DiffOp = { type: 'keep' | 'delete' | 'insert'; line: string };
export function lcsString(a: string, b: string): string;
export function diffLines(a: string[], b: string[]): DiffOp[];
```

- `lcsString` returns **one** longest common subsequence. If there are several, any of them is accepted. Inputs are up to 2000 characters each.
- `diffLines` treats each array element as a line and returns an edit script that turns `a` into `b`:
  - Reading the ops in order, the `keep` and `delete` lines must rebuild `a` exactly, and the `keep` and `insert` lines must rebuild `b` exactly.
  - The script must be **minimal**: the number of `keep` ops equals the LCS length of the two line arrays (so deletes and inserts are as few as possible).
  - Either array may be empty.

```ts
diffLines(['a', 'b', 'c'], ['a', 'c', 'd']);
// [ {keep a}, {delete b}, {keep c}, {insert d} ]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
