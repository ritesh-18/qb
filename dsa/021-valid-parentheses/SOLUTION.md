# 021 · Valid Parentheses: Solution and analysis

## Why interviewers ask this

- **It's the cleanest test of "do you reach for a stack?".** The most recent unclosed bracket is the one that must close next. "Most recent first" is exactly last-in, first-out, which is a stack.
- **It shows whether you handle edge cases without being told.** A closing bracket on an empty stack, leftovers at the end, and the empty string are where most bugs live.
- **It's real.** Every parser, linter, JSON validator and code editor does this. VS Code's bracket-pair colouriser and the "unexpected token" errors you get from TypeScript come from the same idea, with positions attached, which is what L2 asks for.

**At SDE-2 level, they expect you to:** write L1 correctly in five minutes, explain why the stack is the natural fit, and move straight to a follow-up such as error positions or minimum removals (L3 is LeetCode 1249, a common Meta question).

## The key idea

Push openers. On a closer, the top of the stack must be its partner.

```
 s = { [ ( ) ] }
       push {        stack: {
       push [        stack: { [
       push (        stack: { [ (
       ')' pops (    stack: { [      ok
       ']' pops [    stack: {        ok
       '}' pops {    stack: (empty)  ok  → balanced
```

At the end, the stack must be empty. Anything left was never closed.

## How to recognise this pattern

Clues that point to a stack:

- **Nesting.** Brackets, HTML tags, function calls, directories with `..`.
- **"The most recent unfinished thing"** decides what happens next.
- **Matching pairs** where the inner pair must finish before the outer one.

Other problems with the same shape: 071 Simplify Path (`..` pops), 028 Decode String (each `]` closes the latest `[`), 1047 Remove All Adjacent Duplicates, and checking HTML or XML tags.

## Approaches

**1. Brute force: delete pairs until nothing changes.** O(n²) time.

```
repeat:
  s = s.replace('()', '').replace('[]', '').replace('{}', '')
until s stops changing
return s == ''
```

It's correct, because a balanced string always has an adjacent pair somewhere. But each pass is O(n) and can remove only a few characters, so deep nesting like `((((...))))` takes n/2 passes.

**2. Optimal: a stack.** O(n) time, O(n) space.

```
for ch in s:
  if ch is an opener: push ch
  else if stack is empty or pop() != partner(ch): return false
return stack is empty
```

**3. Special case: one bracket type only.** If the input has only `(` and `)`, you don't need a stack at all. A counter of open brackets is enough, giving O(1) space. Mention it, because interviewers like to ask "can you do it in O(1) space?" and the honest answer is "only with one bracket type". With three types you must remember the order of types, which needs O(n) memory in the worst case.

**How to talk through it:** "The naive idea is to keep deleting matched pairs, which works but is quadratic for deep nesting. What I really need is the most recent unmatched opener, which is a stack. That gives one pass and linear time."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Yes or no answer | Stack of characters. Odd length exits early. |
| L2 | Error position, other characters ignored, 1M chars | Stack of **indices**, so you can report where an unclosed opener is. One pass. |
| L3 | Minimum deletions (round brackets only) | Stack of indices of `(`. Mark unmatched `)` during the scan, and leftover `(` at the end. |

### Why store indices in L2?

A stack of characters tells you *what* is open, not *where*. Storing the index gives both, because `s[index]` gives the character back. This small change is the difference between "invalid" and "line 12, column 5". After the scan, the earliest unclosed opener is `stack[0]`, the bottom of the stack.

### Why the L3 greedy is optimal

Scan left to right with a count of open `(`. A `)` that arrives when nothing is open can never be matched by anything later, so it must go. At the end, each `(` still open has no partner, so it must go too. Every removal is forced, so the total is the minimum. Any other answer of the same length is also fine.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
const PAIRS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

export function isValid(s: string): boolean {
  if (s.length % 2 === 1) return false;
  const stack: string[] = [];
  for (const ch of s) {
    if (OPENERS.has(ch)) stack.push(ch);
    else if (stack.pop() !== PAIRS[ch]) return false; // empty stack pops undefined
  }
  return stack.length === 0;
}

export function firstError(s: string): number {
  const stack: number[] = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (OPENERS.has(ch)) stack.push(i);
    else if (ch in PAIRS) {
      const top = stack.pop();
      if (top === undefined || s[top] !== PAIRS[ch]) return i;
    }
  }
  return stack.length === 0 ? -1 : stack[0]!;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `isValid` | O(n) | O(n) for the stack |
| `firstError` | O(n) | O(n) |
| `minRemoveToMakeValid` | O(n) | O(n) |

## Common mistakes

1. **Forgetting the final check.** `'(('` has no mismatches during the scan. You must return `stack.length === 0`, not `true`.
2. **Popping an empty stack** and comparing `undefined` with a crash or a wrong default. Handle the "closer with nothing open" case explicitly.
3. **Using one counter for three bracket types.** `'([)]'` has balanced counts but is invalid.
4. **Building strings in a loop with `replace`** (the brute force) and calling it O(n).
5. **In L3, removing a `(` greedily as soon as you see it.** You can't know whether a `(` is unmatched until the end of the string.
6. **In L2, returning the top of the stack** instead of the bottom for an unclosed opener. The spec asks for the earliest one.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| accepts balanced strings | The normal path, including nesting. |
| rejects wrong order and wrong type | `'([)]'` catches the single-counter mistake. |
| empty, unclosed and unopened | Mistakes 1 and 2. |
| 500 random strings vs brute force | The pair-deleting reference is slow but obviously correct, so it catches subtle logic errors. |
| `firstError` ignores other characters | L2 works on real code, not just bracket strings. |
| first bad closer, earliest unclosed opener | The exact positions the spec asks for (mistake 6). |
| 1,000,000 nested brackets | Rules out the O(n²) brute force. |
| L3 examples and edge cases | Stray `)`, leftover `(`, already-valid input. |
| L3 random property test | Output is balanced, a subsequence, and minimal, so any correct answer passes. |

## How to test

```bash
cd practice/dsa
npm test -- 021
npx vitest 021                  # watch mode
npx vitest run 021 -t "L2"      # one level
npm run test:solution -- 021
```

## Follow-up questions to expect

- **"Can you do it in O(1) space?"** Only for a single bracket type, using a counter. With several types you have to remember the sequence of open types, which can be n/2 long.
- **"What if the input is a stream too large for memory?"** The stack only grows with nesting depth, not input length. Process chunks as they arrive and keep the stack between chunks. If you can bound the depth (JSON parsers often limit it to a few hundred), memory is bounded too, and you reject documents that nest deeper. That limit also protects against denial-of-service inputs like a million `[` characters.
- **"Brackets inside string literals should be ignored."** Add a small state machine: when you see `"`, switch to an "in string" state until the closing quote, and handle escapes like `\"`. This is how real tokenisers work.
- **"What if `*` can be `(`, `)` or empty?"** That's LeetCode 678. Track a range `[lo, hi]` of possible open counts. `(` raises both, `)` lowers both, `*` lowers `lo` and raises `hi`. Clamp `lo` at 0, fail if `hi` drops below 0, and succeed if `lo` is 0 at the end.
- **"Longest valid substring?"** LeetCode 32. Push indices, starting with a sentinel `-1`. On `)`, pop; if the stack becomes empty push the current index as the new base, otherwise the valid length is `i - stack.top`.
