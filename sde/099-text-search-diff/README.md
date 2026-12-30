# 099 · Line Diff Tool

**Topic:** dynamic programming, string algorithms · **Asked at:** GitHub, Atlassian, Google, Microsoft, any team building code review or collaborative editing

Build a small version of `diff` and `patch`: compare two texts line by line, print a unified diff like `git diff`, and apply a patch back. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 099                  # your code
npm run test:solution -- 099     # the reference solution
```

---

## L1 · LCS-based diff

```ts
diffLines('a\nb\nc', 'a\nx\nc');
// [
//   { type: 'equal',  line: 'a' },
//   { type: 'delete', line: 'b' },
//   { type: 'insert', line: 'x' },
//   { type: 'equal',  line: 'c' },
// ]
```

- `splitLines(text)`: the empty string `''` is **zero lines**. Anything else is `text.split('\n')`, so `'a\n'` is `['a', '']`. Use this everywhere so texts round-trip exactly.
- `lcsLength(a: string[], b: string[])` returns the length of the longest common subsequence (LCS): the longest list of lines that appears in both, in order, not necessarily next to each other.
- `diffLines(a, b)` returns `DiffOp[]`, where `DiffOp = { type: 'equal' | 'insert' | 'delete'; line: string }`.
  - Taking every op except inserts gives the lines of `a`. Taking every op except deletes gives the lines of `b`.
  - The number of `equal` ops must be exactly the LCS length (so the diff is as small as possible).
  - **When there's a choice, put deletes before inserts.** Build the table of LCS lengths for suffixes, then walk forwards from the start: on equal lines emit `equal`; otherwise emit `delete` if dropping the line from `a` keeps an LCS at least as long as dropping it from `b`, else `insert`.

## L2 · Unified diff output

`unifiedDiff(a, b, { context = 3, fromFile = 'a', toFile = 'b' })` returns a string in the unified format, built from the L1 diff. `formatUnified(ops, options)` does the same for any op list (so you can reuse it in L3).

```
--- a
+++ b
@@ -1,3 +1,3 @@
 a
-b
+B
 c
```

- If nothing changed, return `''`. Otherwise start with `--- fromFile` and `+++ toFile`.
- Each hunk shows the changed lines plus up to `context` unchanged lines before and after.
- Two changes go in the **same hunk** if the number of unchanged lines between them is at most `2 × context`. Otherwise they start a new hunk.
- Hunk header: `@@ -oldStart,oldCount +newStart,newCount @@`. Starts are 1-based. Always print the count. **If a count is 0, the start is the number of the line before the range** (so inserting into an empty file is `@@ -0,0 +1,2 @@`).
- Body lines are `' '` + line for equal, `'-'` + line for delete, `'+'` + line for insert.
- Every output line, including the last, ends with `'\n'`.
- `context` must be an integer of at least 0, or throw a `RangeError`.

## L3 · Myers diff and applying a patch

- `myersDiff(a, b)` returns a `DiffOp[]` with the same guarantees as `diffLines` (rebuilds both sides, minimal number of inserts plus deletes), using Myers' O((N + M) · D) algorithm, where D is the number of edits. The order of deletes and inserts inside a changed block may differ from L1.
  - It must diff two 20,000-line files with about 20 edits in well under a second. A full LCS table would need 400 million cells.
- `applyPatch(original, patch)` applies a unified diff and returns the new text.
  - Skip anything before the first `@@` line (the `---` and `+++` headers). Ignore empty lines and lines starting with `\`.
  - Apply each hunk at exactly the line its header names (no fuzzy matching). Context (`' '`) and delete (`'-'`) lines must match the original exactly, or throw a `PatchConflictError`.
  - Throw a `PatchConflictError` if a hunk starts before the end of the previous hunk or past the end of the file.
  - An empty patch returns `original` unchanged.
  - `applyPatch(a, unifiedDiff(a, b, { context }))` must equal `b` for any texts and any context.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
