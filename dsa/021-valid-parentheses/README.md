# 021 · Valid Parentheses

**Pattern:** stack · **Asked at:** Amazon, Microsoft, Meta, Flipkart and most phone screens

You get a string of brackets. Decide whether every bracket is closed by the right type of bracket, in the right order. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 021                  # your code
npm run test:solution -- 021     # the reference solution
```

---

## L1 · Is the string balanced?

```ts
export function isValid(s: string): boolean;
```

- `s` contains only the six characters `(`, `)`, `[`, `]`, `{`, `}`.
- Return `true` when every opening bracket is closed by the same type of bracket, closings happen in the reverse order of openings, and no closing bracket appears without a matching opener.
- The empty string is balanced.
- Constraints: `0 <= s.length <= 1,000,000`.

```ts
isValid('()[]{}');    // true
isValid('{[()()]}');  // true
isValid('([)]');      // false: ']' closes '(' 
isValid('(');         // false: never closed
isValid('');          // true
```

## L2 · Report where it breaks, in one pass

```ts
export function firstError(s: string): number;
```

Editors and compilers don't just say "invalid". They point at the problem.

- `s` may now contain **any** characters. Characters other than the six brackets are ignored.
- Scan left to right. If a closing bracket has no opener, or closes the wrong type, return **its index**.
- If the scan finishes and some openers are still open, return the index of the **earliest** unclosed opener.
- Return `-1` if the string is balanced.
- `isValid` and `firstError` must be **O(n) time, one pass**. The tests run 1,000,000 characters with a time limit, which rules out repeatedly deleting `()` pairs (that's O(n²)).

```ts
firstError('if (a[i] > 0) { f(x); }'); // -1
firstError('{[(])}');                  // 3: ']' arrives while '(' is open
firstError('x(()');                    // 1: the '(' at index 1 is never closed
```

## L3 · Fix it with the fewest deletions

```ts
export function minRemoveToMakeValid(s: string): string;
```

- `s` contains `(`, `)` and lowercase letters only.
- Remove the **fewest** brackets so that the result is balanced, keeping every other character in its original order.
- If several answers have the same length, any of them is accepted. The tests check that your output is balanced, is a subsequence of `s`, and has the minimum length difference.

```ts
minRemoveToMakeValid('a)b(c)d'); // 'ab(c)d'
minRemoveToMakeValid('))((');    // ''
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
