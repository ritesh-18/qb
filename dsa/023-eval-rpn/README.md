# 023 · Evaluate Reverse Polish Notation

**Pattern:** stack · **Asked at:** Amazon, LinkedIn, Google, Atlassian

In Reverse Polish Notation (postfix), each operator comes **after** its two operands: `2 1 + 3 *` means `(2 + 1) * 3`. Evaluate such expressions, then build the converter from normal (infix) notation. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 023                  # your code
npm run test:solution -- 023     # the reference solution
```

---

## L1 · Evaluate postfix

```ts
export function evalRPN(tokens: string[]): number;
```

- Each token is an integer (possibly negative, like `"-11"`) or one of `+`, `-`, `*`, `/`.
- For an operator, the **left** operand is the one pushed first. `["10", "3", "-"]` is `10 - 3 = 7`.
- Division **truncates toward zero**: `-7 / 2` is `-3`, and `-1 / 2` is `0` (return `0`, never `-0`).
- Errors:
  - An operator without two operands, a token that is neither an integer nor an operator, an empty token list, or more than one value left at the end throws a `SyntaxError`.
  - Division by zero throws a `RangeError`.

```ts
evalRPN(['2', '1', '+', '3', '*']);   // 9
evalRPN(['4', '13', '5', '/', '+']);  // 6   (13 / 5 truncates to 2)
evalRPN(['1', '+']);                  // throws SyntaxError
```

## L2 · One pass, precise errors

- **O(n) time, one pass.** Repeatedly finding an operator and splicing the array is O(n²). The tests use 300,000 tokens.
- Deep stacks must work: `2 2 2 ... 2 - - - ... -` keeps 150,000 values on the stack. Don't use recursion.
- Every `SyntaxError` message must contain `token <i>`, where `i` is the 0-based index of the offending token. For "too many values left at the end", use `i = tokens.length`.

```ts
evalRPN(['1', '2', '+', '*']);  // SyntaxError: not enough operands for '*' at token 3
```

## L3 · From infix to postfix

```ts
export function toRPN(expr: string): string[];
export function evalInfix(expr: string): number;
```

- `expr` contains non-negative integers, `+ - * /`, parentheses and spaces.
- `*` and `/` bind tighter than `+` and `-`. All four are **left-associative**: `10 - 4 - 3` is `(10 - 4) - 3 = 3`.
- `toRPN` returns the postfix tokens (numbers as strings). Use the **shunting-yard** algorithm.
- `evalInfix` returns the value, with the same division rule as L1.
- Throw a `SyntaxError` for unmatched parentheses, a missing operand (`1 + `), two numbers in a row (`1 2`), or any other character (`2 ^ 3`).
- Unary minus is **not** supported in this level.

```ts
toRPN('1 + 2 * 3');      // ['1', '2', '3', '*', '+']
evalInfix('(1 + 2) * 3'); // 9
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
