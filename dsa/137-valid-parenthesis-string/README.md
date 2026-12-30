# 137 · Valid Parenthesis String

**Topic:** greedy (range of possible balances) · **Asked at:** Meta, Amazon, Microsoft, Bloomberg, Zomato

A string contains only `(`, `)` and `*`. Each `*` is a wildcard: it can act as `(`, as `)`, or as nothing at all. Decide whether there is some way to choose the wildcards so that the brackets are balanced. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 137                  # your code
npm run test:solution -- 137     # the reference solution
```

**Balanced** means: every `(` has a matching `)` after it, every `)` has a matching `(` before it. Equivalently, reading left to right, the count of open brackets never goes below zero and ends at zero.

**Input:** a string `s`.
**Output:** a boolean (L1, L2) or a resolved string (L3).
**Constraints:** `0 <= s.length <= 300,000`.

---

## L1 · Is it valid?

```ts
export function checkValidString(s: string): boolean;
```

- Return `true` if the `*` characters can be chosen so that `s` is balanced.
- The empty string is balanced: return `true`.
- If `s` contains any character other than `(`, `)` or `*`, throw a `RangeError`.

```ts
checkValidString('()');    // true
checkValidString('(*)');   // true   (* as nothing)
checkValidString('(*))');  // true   (* as '(')
checkValidString(')*(');   // false
```

## L2 · O(n) time, O(1) space

- `checkValidString` must run in **O(n) time and O(1) extra space**.
- A dynamic-programming table over `(index, open count)` is O(n²) time. Trying every choice for every `*` is O(3^stars). Neither will finish on the 300,000-character tests.

## L3 · Show the choice

```ts
export function resolveStars(s: string): string | null;
```

- If `s` can be balanced, return a string of the **same length** where each `*` is replaced by `(`, `)` or `_` (underscore means "nothing"). All other characters stay as they are. After removing the underscores, the result must be balanced.
- If `s` can't be balanced, return `null`.
- If several choices work, any one is accepted.
- Same validation as L1. Must run in O(n) time (O(n) extra space is fine).

```ts
resolveStars('(*))');  // '(())'
resolveStars('(*)');   // '(_)'
resolveStars('*');     // '_'
resolveStars('(()*');  // '(())'
resolveStars('))');    // null
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
