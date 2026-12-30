# 023 · Evaluate Reverse Polish Notation: Solution and analysis

## Why interviewers ask this

- **It checks that you see a stack as "pending work".** Numbers wait on the stack until an operator needs them. It's the same idea used by the JVM, Python's bytecode interpreter and WebAssembly, which are all stack machines.
- **It rewards care with small details.** Operand order for `-` and `/`, truncation toward zero, and invalid input are where people lose marks.
- **The follow-up is a real parser.** Converting infix to postfix (Dijkstra's shunting-yard algorithm) is what calculators, spreadsheet formula engines and query languages do. Building a small expression evaluator, for example for feature flags or pricing rules, is a normal backend task.

**At SDE-2 level, they expect you to:** finish L1 quickly with the right operand order, validate input instead of crashing, and explain shunting-yard well enough to code it (LeetCode 224 and 227, "Basic Calculator", are its common forms).

## The key idea

Scan left to right. Push numbers. On an operator, pop two values, apply the operator, push the result.

```
 tokens: 4 13 5 / +
   4     stack: [4]
   13    stack: [4, 13]
   5     stack: [4, 13, 5]
   /     pop 5 (b), pop 13 (a) → 13/5 = 2   stack: [4, 2]
   +     pop 2, pop 4 → 6                   stack: [6]
 end: exactly one value → 6
```

The value popped **first** is the **right** operand.

## How to recognise this pattern

- An operator acts on the most recent unfinished values.
- Expressions, nested function calls, or undo history.
- Related problems: 224 and 227 Basic Calculator, 150 (this one), 1006 Clumsy Factorial, and 394 / question 028 Decode String, which uses the same "push until you can reduce" shape.

## Approaches

**1. Brute force: find and replace.** O(n²) time.

```
while there is an operator:
  i = index of the first operator
  replace tokens[i-2], tokens[i-1], tokens[i] with their result
```

Each splice moves the rest of the array, so a long chain is quadratic.

**2. Optimal: a stack.** O(n) time, O(n) space.

```
for tok in tokens:
  if tok is an operator: b = pop(); a = pop(); push(apply(tok, a, b))
  else: push(number(tok))
return the single value left
```

**3. Recursion from the end** (read the last token as the root, then recurse for the right operand, then the left). It's elegant, but with 150,000 nested operands it overflows the call stack. Mention it, then pick the loop.

**How to talk through it:** "Postfix means an operator always applies to the two most recent values. That's a stack. Each token is pushed and popped at most once, so it's linear."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Evaluation, truncation, errors | Stack of numbers. `Math.trunc(a / b) + 0` for division. `SyntaxError` vs `RangeError` for different failures. |
| L2 | 300k tokens, deep stacks, error positions | One loop with an index, no recursion. The index goes into every error message. |
| L3 | Infix input | Shunting-yard: an output list and an operator stack. A flag `expectOperand` catches syntax errors as you scan. |

### Shunting-yard in one paragraph

Numbers go straight to the output. When an operator arrives, first move to the output every operator on the stack that binds **at least as tightly** (that "at least" is what makes `-` and `/` left-associative). Then push the new operator. `(` is pushed as a barrier. `)` pops operators to the output until the matching `(`. At the end, move everything left to the output.

```
 1 + 2 * 3
   1   out: 1
   +   ops: +
   2   out: 1 2
   *   * binds tighter than +, so just push.  ops: + *
   3   out: 1 2 3
 end   out: 1 2 3 * +
```

### Why truncation needs `+ 0`

`Math.trunc(-1 / 2)` is `-0` in JavaScript. It prints as `0` but `Object.is(-0, 0)` is false, and `1 / -0` is `-Infinity`. Adding `0` turns `-0` into `0`. Java and C++ integer division truncate toward zero natively. Python's `//` floors instead, so `-7 // 2` is `-4`, which is a classic bug when solving this in Python.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function evalRPN(tokens: string[]): number {
  const stack: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    if (OPS.has(tok)) {
      if (stack.length < 2) throw new SyntaxError(`not enough operands for '${tok}' at token ${i}`);
      const b = stack.pop()!; // right operand is on top
      const a = stack.pop()!;
      stack.push(apply(tok, a, b));
    } else if (INT.test(tok)) {
      stack.push(Number(tok));
    } else {
      throw new SyntaxError(`unknown token '${tok}' at token ${i}`);
    }
  }
  if (stack.length !== 1) throw new SyntaxError(`expected one result, found ${stack.length} at token ${tokens.length}`);
  return stack[0]!;
}

// shunting-yard: the operator step
while (ops.length > 0 && top !== '(' && PRECEDENCE[top] >= PRECEDENCE[ch]) out.push(ops.pop()!);
ops.push(ch);
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `evalRPN` | O(n) | O(n) stack in the worst case (all numbers first) |
| `toRPN` | O(n) | O(n) |
| `evalInfix` | O(n) | O(n) |

## Common mistakes

1. **Swapping operands.** Popping `a` first and computing `a - b` gives `3 - 10` for `10 3 -`.
2. **Using `Math.floor` for division.** It rounds `-7 / 2` to `-4`. The rule is truncation toward zero.
3. **Checking for operators with `isNaN`**, or testing `tok[0] === '-'`. `"-11"` is a number, `"-"` is an operator.
4. **Not checking the stack size at the end.** `['1', '2']` has no errors during the scan but is not a valid expression.
5. **Recursion on deep input**, which overflows the stack at around 10,000 frames in Node.
6. **In shunting-yard, using `>` instead of `>=`** when popping. That makes `-` right-associative, so `10 - 4 - 3` gives `9`.
7. **Forgetting to pop the `(`** after handling `)`, which leaves a stray `(` that later looks like an unmatched bracket.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| simple expressions | The README examples. |
| operand order | Mistake 1. |
| negatives and truncation | Mistakes 2 and 3, plus the `-0` rule. |
| `SyntaxError` and `RangeError` | Each kind of bad input has a specific error. |
| 400 random expressions vs brute force | The splice-based reference is slow but simple, so it checks every operator combination. |
| error messages name the token index | The L2 contract for useful errors. |
| 300,000-token chain and deep stack | Rules out O(n²) splicing and recursion (mistake 5). |
| `toRPN` output | Precedence, parentheses and left-associativity (mistake 6). |
| `evalInfix` values | End-to-end, including nested parentheses. |
| bad infix | Unmatched brackets, missing operands, unknown characters (mistake 7). |
| 300 random infix vs JavaScript | JavaScript's own `+ - *` is an independent reference. |

## How to test

```bash
cd practice/dsa
npm test -- 023
npx vitest 023                  # watch mode
npx vitest run 023 -t "L2"      # one level
npm run test:solution -- 023
```

## Follow-up questions to expect

- **"Support unary minus, like `-(2 + 3)` or `2 * -3`."** In the tokeniser, a `-` that appears where an operand is expected is unary. Give it its own token (for example `neg`) with the highest precedence and right-associativity, and in the evaluator pop **one** value for it.
- **"Evaluate infix directly, without building the RPN list."** Keep two stacks, values and operators. Whenever you would output an operator, apply it to the top two values instead. This is the usual answer to LeetCode 227 and uses the same memory.
- **"Add variables and functions, like `max(a, b) * 2`."** Tokenise identifiers, look variables up in a map, and treat a function name as an operator with an argument count. At this point a small recursive-descent parser building a syntax tree is usually cleaner, and you can then cache the tree and evaluate it many times with different variables.
- **"Numbers are too large for 64-bit."** Use `BigInt` in JavaScript (`BigInt` division already truncates toward zero) or a decimal library for money. Never use floating point for currency.
- **"This runs user-supplied formulas on our server. What could go wrong?"** Limit the input length and nesting depth, never use `eval`, and set a time budget. A formula like `9*9*9*...` is cheap here, but if you add exponentiation, `9^9^9` can take a very long time.
