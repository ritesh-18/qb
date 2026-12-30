# 137 · Valid Parenthesis String: Solution and analysis

## Why interviewers ask this

- **It upgrades a problem everyone knows.** Valid Parentheses (question 021) is a counter or a stack. Adding a wildcard turns one possible count into *a set* of possible counts, and the trick is noticing that set is always a range `[lo, hi]`.
- **It shows how you go from brute force to DP to greedy.** Trying every choice is O(3^k). A DP over `(index, open count)` is O(n²). The greedy keeps only the two ends of the range and is O(n) with O(1) space. Interviewers like to watch that progression.
- **It's about uncertainty, which is a real engineering idea.** Tracking "the lowest and highest value this could be" is how you reason about clock skew, buffer bounds, or ranges in static analysis.
- **The follow-up (show the actual choice) checks whether you can produce a witness,** not just a yes or no. That needs a different technique: two stacks of indices.

**At SDE-2 level, they expect you to:** explain the range idea clearly, write the greedy without the classic clamping bug, and either produce a witness with two stacks or explain the two-pass alternative.

## The key idea

Track the range of possible "open bracket counts" after each character:

- `(`: every possibility goes up by 1. `lo++`, `hi++`.
- `)`: every possibility goes down by 1. `lo--`, `hi--`.
- `*`: it could be `(`, `)` or nothing, so the range widens. `lo--`, `hi++`.

Two rules keep it honest:

- If `hi < 0`, even treating every `*` as `(` isn't enough. Return `false`.
- If `lo < 0`, set `lo = 0`. A negative count isn't a real option (it would mean a `)` with nothing to match), so those choices are thrown away.

At the end, the string is valid if `0` is a possible count, which means `lo === 0`.

```text
 s:   (   *   )   )
 lo:  1   0   0*  0        * clamped from -1 to 0
 hi:  1   2   1   0        hi never < 0, lo ends at 0 → true

 s:   )   *   (
 lo: -1                    hi = -1 < 0 → false straight away
```

**Why is the set always a contiguous range?** Every step either shifts all values by the same amount, or (for `*`) takes the union of `x - 1`, `x` and `x + 1` for every `x` in a range, which is again a range. Clamping at 0 cuts off one end. So two numbers describe the whole set.

## How to recognise this pattern

- A wildcard or "unknown" that can take several values, and you only need **whether** some choice works.
- The state is a single number (a balance, a count, a level), and each step moves it by a small amount.
- A DP over `(position, value)` works but is O(n × range).

Other problems that use the same "track a range of possible states" idea:

- **Valid Parentheses** (question 021): the version without wildcards, where the range is a single number.
- **Minimum Add to Make Parentheses Valid**: count how often the balance would go negative, plus what's left at the end.
- **Jump Game** (question 132): the set of reachable indices is always a range, so one number describes it.

## Approaches

**1. Brute force, O(3^k × n).** Try all three choices for each of the `k` stars. Fine for tiny inputs, and it's the reference in the tests.

**2. DP, O(n²) time.** `dp[i][open]` is true if the first `i` characters can leave `open` brackets open. Each character moves `open` by -1, 0 or +1. Correct, but 300,000² is far too much.

```text
dp[0][0] = true
for each char, for each open with dp true: move to open±1 (or stay for '*')
answer: dp[n][0]
```

**3. Two passes, O(n) time, O(1) space.** Left to right, treat every `*` as `(`: the balance must never go negative. Right to left, treat every `*` as `)`: the reverse balance must never go negative. If both hold, the string is valid. It's a good alternative to mention, and the tests use it as a second reference.

**4. Range greedy, O(n) time, O(1) space, one pass.** The `[lo, hi]` method above. Note that the DP's set of reachable `open` values at each step is exactly `[lo, hi]` (with matching parity at each step), so this is the DP compressed to two numbers.

**How to talk through it:** "Without stars I'd keep one counter. With stars, the counter could be several values. That set is always a range, so I keep its lowest and highest values. If the highest goes negative, it's impossible. The lowest I clamp at zero, since negative counts aren't real. At the end, zero must be in the range."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Is it valid, plus input validation | Any correct approach. Validate characters first. |
| L2 | O(n) time, O(1) space, 300,000 characters | The `[lo, hi]` range with clamping. |
| L3 | Return one actual choice for every `*` | Two stacks of indices: unmatched `(` and unused `*`. |

### Building a witness with two stacks (L3)

The range greedy says *whether* a choice exists but doesn't remember which. To build one:

1. Walk left to right with a stack of unmatched `(` indices and a stack of `*` indices.
2. On `)`: match it with the most recent unmatched `(` if there is one. Otherwise, turn the most recent `*` into `(`. If neither exists, fail.
3. At the end, each leftover `(` needs a `*` **to its right** to act as `)`. Pop both stacks together: the latest `(` with the latest `*`. If that `*` is before the `(`, fail.
4. Every unused `*` becomes nothing (`_`).

```text
 s = ( ( ) *
 i=0 '(' opens=[0]      i=1 '(' opens=[0,1]
 i=2 ')' match 1 → opens=[0]
 i=3 '*' stars=[3]
 end: open 0 with star 3 (3 > 0) → '(' '(' ')' ')'
```

**Why prefer real brackets over stars when matching `)`?** Stars are flexible and may be needed later to close a leftover `(`. Using a real `(` first keeps more options open. **Why pop the latest `(` and the latest `*` at the end?** Matching the rightmost leftover `(` with the rightmost star is safe. If the rightmost star is to the left of the rightmost `(`, no star can close that `(`.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function checkValidString(s: string): boolean {
  validate(s);
  let lo = 0, hi = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(') { lo++; hi++; }
    else if (c === ')') { lo--; hi--; }
    else { lo--; hi++; }
    if (hi < 0) return false;   // too many ')' even with every '*' as '('
    if (lo < 0) lo = 0;         // throw away impossible negative counts
  }
  return lo === 0;
}

// L3
for (let i = 0; i < s.length; i++) {
  const c = s[i];
  if (c === '(') opens.push(i);
  else if (c === '*') stars.push(i);
  else if (opens.length > 0) opens.pop();
  else if (stars.length > 0) out[stars.pop()!] = '(';
  else return null;
}
while (opens.length > 0) {
  const open = opens.pop()!, star = stars.pop();
  if (star === undefined || star < open) return null;
  out[star] = ')';
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `checkValidString` | O(n) | O(1) |
| `resolveStars` | O(n) | O(n) for the stacks and the output |
| DP | O(n²) | O(n) with a rolling row |
| Brute force | O(3^k × n) | O(n) recursion |

## Common mistakes

1. **Not clamping `lo` at 0.** Without it, `(*)(` can look valid, because `lo` dips below 0 in the middle and "pays back" later.
2. **Clamping `hi` instead of returning `false`.** If `hi < 0`, no choice works. That's an immediate failure, not something to adjust.
3. **Checking `hi === 0` at the end instead of `lo === 0`.** Zero only needs to be *somewhere* in the range.
4. **Counting stars and brackets without looking at order.** `*(` has one star and one `(`, but the star comes first, so it can't close the bracket.
5. **In L3, using a `*` for a `)` when a real `(` is available.** It can waste a star that a later `(` needs.
6. **In L3, matching a leftover `(` with a star to its left.** A star before a `(` can't act as its closing bracket.
7. **Recursion without memo on long inputs.** It's exponential, and deep recursion overflows the stack in Node.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic valid examples | Star as nothing and star as `(`. |
| impossible strings | Including `*(`, which catches order-blind counting (mistake 4). |
| empty, stars only, single brackets | Edge cases. |
| invalid characters | The `RangeError` contract. |
| 500 random strings vs brute force | Every choice tried exhaustively for strings up to 12 characters. |
| `(*)(`, `**((`, `(*()` | Target the clamping logic (mistake 1). |
| 300,000-character valid string | Deep nesting. The DP would need about 10¹⁰ steps. |
| 300,000 characters with one `(` that no star can close | Order matters on a large input. |
| 300,000 random characters | Compared with the independent two-pass check. |
| L3 known outputs | The witness matches the documented examples. |
| L3 random vs brute force | Any valid witness is accepted. It's checked for length, unchanged brackets and balance, and `null` must match impossibility exactly. |
| L3 on 300,000 characters | Leading stars must become `_`, trailing stars must close the opens. |

## How to test

```bash
cd practice/dsa
npm test -- 137
npx vitest 137                  # watch mode
npx vitest run 137 -t "L2"      # one level
npm run test:solution -- 137
```

## Follow-up questions to expect

- **"Return the minimum number of stars that must be used as brackets."** Use the two-stack method but prefer real brackets everywhere (it already does). The answer is the number of stars it turns into `(` or `)`. Every one of those is forced, because they replace a missing real bracket.
- **"Several bracket types, like `()[]{}`, with wildcards."** The range trick breaks, because a wildcard must also pick a type and the state is a whole stack, not a count. This becomes an interval DP (O(n³)), which is a good thing to say before trying to code it.
- **"Count how many choices of stars give a valid string."** Use the DP `dp[i][open]` with counts instead of booleans, modulo a large prime. O(n²), because counting needs the whole distribution, not just its range.
- **"Validate a stream of characters."** The range greedy is already single-pass with O(1) memory. You can reject as soon as `hi < 0`, and accept only at the end.
- **"Where does this show up in real code?"** Parsers that recover from errors (editors that highlight unmatched brackets while you type), template engines with optional delimiters, and any check of the form "could this sequence of increments and decrements stay within bounds?"
