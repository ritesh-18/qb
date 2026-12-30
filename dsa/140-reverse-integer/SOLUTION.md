# 140 · Reverse Integer (32-bit overflow): Solution and analysis

## Why interviewers ask this

- **The reversing is trivial. The overflow check is the question.** In Java, C, C++, Go or Rust, `result * 10 + digit` on a fixed-size integer can silently wrap around to a garbage value (or, in C, it's undefined behaviour). Interviewers want to see you check *before* the multiplication, not after.
- **It reveals whether you know how integers work in your language.** In JavaScript, numbers are 64-bit floats, so a 32-bit overflow never happens by itself. You must apply the limits on purpose, and know that `%` and division behave differently for negative numbers.
- **It's a warm-up that filters fast.** Many first-round screens use it. Missing the overflow check, returning `-0`, or mishandling `-2^31` are common reasons people lose points on an "easy" problem.
- **Real bugs:** integer overflow has caused real incidents, from the Ariane 5 rocket failure (a 64-bit float converted to a 16-bit integer) to the many "2038 problem" fixes for 32-bit Unix timestamps. Parsing numbers safely is a daily backend task: `parseInt` on user input, IDs, prices in the smallest currency unit.

**At SDE-2 level, they expect you to:** write the pop/push loop with a correct pre-check in a few minutes, explain why `-2^31` is special, and do the palindrome follow-up without reversing the whole number.

## The key idea

Peel digits off the end and push them onto the result:

```text
 x = 123, result = 0
 digit = 3, x = 12, result = 3
 digit = 2, x = 1,  result = 32
 digit = 1, x = 0,  result = 321
```

**The overflow check comes before `result = result * 10 + digit`.** With `MAX = 2^31 - 1 = 2147483647`:

- If `result > 214748364` (that's `MAX / 10`, truncated), then `result * 10` is already too big.
- If `result === 214748364`, then the push is safe only if `digit <= 7` (the last digit of `MAX`).

The same check, mirrored, for the negative side with `MIN = -2147483648`: `result < -214748364`, or equal with `digit < -8`.

Working with the **signed** value avoids a classic trap: `Math.abs(-2^31)` is `2^31`, which doesn't fit in a 32-bit int. If you never take the absolute value, you never hit that.

### Negative numbers in JavaScript

In JavaScript (and Java, C and Go), `%` keeps the sign of the left side: `-123 % 10 === -3`. So for negative `x`, every digit is negative, and `result` grows more negative. That's exactly what you want, and it means one loop handles both signs. Use `Math.trunc(x / 10)`, not `Math.floor`, because `Math.floor(-12.3)` is `-13`. (Python is different: `-123 % 10 == 7` and `//` rounds down. Watch for this if you switch languages.)

## How to recognise this pattern

- "Assume the environment can only store 32-bit (or 64-bit) integers."
- Building a number digit by digit: parsing, reversing, converting bases.
- Anything with `result * base + digit` on fixed-size integers.

Other problems that use the same "check before you multiply" idea:

- **String to Integer (atoi)**: parse digits and clamp to the 32-bit range on overflow, using the same pre-check.
- **Palindrome Number** (L3 here): reverse only half, so overflow can't happen at all.
- **Divide Two Integers**: the `-2^31 / -1` case overflows, and the usual approach works with negative numbers to avoid it.

## Approaches

**1. Strings, O(d) where d is the number of digits.** `String(Math.abs(x)).split('').reverse().join('')`, add the sign, parse, compare with the limits. Correct in JavaScript because the intermediate value fits in a double. Say it, then say it doesn't answer the real question.

**2. Arithmetic with a 64-bit intermediate.** Reverse into a `long` and compare with the 32-bit limits at the end. Works for L1 in Java, but it's a cheat the interviewer will close with "now do it without a wider type". It also doesn't help for L2, where there's no wider type.

**3. Arithmetic with a pre-check, O(d) time, O(1) space.** The loop above. It works for any width, which is why L2 is the same code with `bigint` and different limits.

**How to talk through it:** "I pop the last digit with `% 10` and push it with `* 10 +`. Before pushing, I check against `MAX / 10`: if the result is already larger, multiplying overflows. If it's equal, the digit must be at most 7. I do the mirrored check for negatives, and I keep the sign throughout so I never take the absolute value of `-2^31`."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | 32-bit reverse, return 0 on overflow | Pop/push loop with a pre-check on both sides. Truncating division. Normalise `-0`. |
| L2 | 64-bit signed with `bigint` | The same loop, with limits `LONG_MAX / 10n` and `LONG_MAX % 10n`. `bigint` division truncates toward zero like Java's `long`. |
| L3 | Palindrome number without overflow | Reverse only the lower half and compare. Reject negatives and trailing zeros first. |

### Why `-2^63` is the interesting L2 case

`-9223372036854775808` has no positive counterpart in signed 64-bit. A solution that does `abs(x)`, reverses, then puts the sign back would overflow on a real `long`, even though the answer, `-8085774586302733229`, fits. Keeping the value signed avoids that. The tests also include reversals that land exactly on `LONG_MAX` and `LONG_MIN`, and one that misses by 2.

### Half reversal for palindromes (L3)

Reversing the whole number can overflow (`2147483647` reversed doesn't fit). Instead, move digits from `x` to `half` until `half >= x`. Now `half` holds the reversed lower half:

```text
 x = 12321
 x = 1232, half = 1
 x = 123,  half = 12
 x = 12,   half = 123    stop (half >= x)
 odd digit count: compare x with half / 10 → 12 === 12 ✓

 x = 1221
 x = 122, half = 1
 x = 12,  half = 12      stop
 even digit count: x === half ✓
```

`half` never has more digits than the original's half, so it can't overflow. Two early exits matter: negatives are never palindromes, and a number ending in 0 (other than 0 itself) can't be one, because it would need to start with 0. Without the second check, `10` passes: `x = 1, half = 0`, then `x = 0, half = 1`, and `0 === trunc(1 / 10)` is true.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function reverseInteger(x: number): number {
  assertInt32(x);
  let result = 0;
  while (x !== 0) {
    const digit = x % 10;               // negative for negative x
    x = Math.trunc(x / 10);
    if (result > 214748364 || (result === 214748364 && digit > 7)) return 0;
    if (result < -214748364 || (result === -214748364 && digit < -8)) return 0;
    result = result * 10 + digit;
  }
  return result === 0 ? 0 : result;     // never -0
}

export function isPalindromeNumber(x: number): boolean {
  assertInt32(x);
  if (x < 0) return false;
  if (x !== 0 && x % 10 === 0) return false;
  let half = 0;
  while (x > half) { half = half * 10 + (x % 10); x = Math.trunc(x / 10); }
  return x === half || x === Math.trunc(half / 10);
}
```

The solution file computes `214748364`, `7` and `-8` from the limits instead of hard-coding them, and the `bigint` version follows the same shape.

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `reverseInteger` | O(d), d ≤ 10 digits, so O(1) in practice | O(1) |
| `reverseInteger64` | O(d), d ≤ 19 | O(1) |
| `isPalindromeNumber` | O(d / 2) | O(1) |
| String version | O(d) | O(d) for the string |

## Common mistakes

1. **Checking for overflow after multiplying.** On a fixed-size integer the value has already wrapped, so the check sees garbage. In JavaScript it happens to work for L1, which is exactly why interviewers ask you to explain it.
2. **Taking `Math.abs(x)` first.** Fine in JavaScript for 32-bit, but on a real `int` or `long` the absolute value of the minimum overflows.
3. **Using `Math.floor(x / 10)` for negative numbers.** It rounds toward minus infinity, so `-123` becomes `-13`, and the loop never reaches 0 (it gets stuck at -1).
4. **Returning `-0`.** `reverseInteger(-0)` or some edge paths can produce `-0`, which `Object.is` and some serialisers treat differently from `0`.
5. **Forgetting the trailing-zero check in the palindrome.** `10` would pass the half-reversal comparison.
6. **Reversing the whole number for the palindrome.** It can overflow for large inputs and does twice the work.
7. **Comparing with `MAX / 10` without truncating.** `2147483647 / 10` is `214748364.7` in JavaScript, which makes `result === MAX / 10` never true and the check subtly wrong.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| positive and negative | Core behaviour, and that one loop handles both signs. |
| trailing zeros, `0` | `120 → 21`, `-1000 → -1`, and `Object.is(…, 0)` catches `-0` (mistake 4). |
| overflow cases | `1534236469`, `INT_MAX` and `INT_MIN` all overflow when reversed. |
| results at the edge | `1463847412 → 2147483641` fits. Catches checks that are off by one. |
| invalid inputs | `RangeError` for out-of-range and fractional values. |
| 2,000 random inputs vs a string reference | Mixes small values, trailing zeros and the full range. |
| L2 ordinary values and overflow | Basic `bigint` behaviour. |
| L2 `-2^63` | The value with no positive counterpart. |
| L2 exact limits | Reversals that land on `LONG_MAX` and `LONG_MIN` exactly, and one just past. |
| L2 2,000 random 64-bit values | Varied digit counts, both signs. |
| L3 palindromes and non-palindromes | Including `10` and `1000021` (mistake 5). |
| L3 largest values | `2147447412` is a palindrome near the limit. Reversing it fully would be fine, but `INT_MAX` reversed overflows. |
| L3 random plus 1,000 built palindromes | Random numbers are rarely palindromes, so the test also builds real ones of odd and even length. |

## How to test

```bash
cd practice/dsa
npm test -- 140
npx vitest 140                  # watch mode
npx vitest run 140 -t "L2"      # one level
npm run test:solution -- 140
```

## Follow-up questions to expect

- **"Implement atoi (string to integer) with clamping."** Skip spaces, read an optional sign, then digits, with the same pre-check. On overflow, return `MAX` or `MIN` instead of 0. Stop at the first non-digit.
- **"Do it in Python, where integers never overflow."** You'd reverse freely, then check the range at the end. Mention that Python's `%` and `//` round toward minus infinity, so you'd handle the sign separately: reverse `abs(x)` and reapply the sign. Python has no fixed-size `int`, so `abs` is safe there.
- **"Reverse the bits instead of the digits."** Loop 32 times: `result = (result << 1) | (x & 1)`, `x >>>= 1`. In JavaScript, finish with `>>> 0` if you want an unsigned result. There's also a divide-and-conquer version with masks that swaps halves, then quarters, and so on.
- **"Why not just use 64-bit for everything?"** Memory and bandwidth: a column of a billion IDs is 4 GB as 32-bit and 8 GB as 64-bit. Some protocols and file formats fix the width. And sometimes there's no wider type, as in L2. Knowing the pre-check pattern means you're never stuck.
- **"Where does overflow cause real bugs?"** Money stored in cents in a 32-bit int (about 21 million dollars maximum), timestamps in seconds in a signed 32-bit int (runs out in January 2038), and array index arithmetic like `(lo + hi) / 2` in binary search, which overflows for large arrays. The fix there is `lo + (hi - lo) / 2`.
