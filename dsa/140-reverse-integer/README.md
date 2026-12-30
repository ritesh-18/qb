# 140 · Reverse Integer (32-bit overflow)

**Topic:** math, overflow handling · **Asked at:** Bloomberg, Amazon, Apple, Adobe, Infosys and many first-round screens

Reverse the decimal digits of an integer, keeping its sign. The catch: the machine can only hold integers of a fixed size, so if the reversed number doesn't fit, you must say so instead of returning a wrong value. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 140                  # your code
npm run test:solution -- 140     # the reference solution
```

**The interview rule for every level:** work with digits using arithmetic (`% 10` and division by 10). Converting to a string and reversing it is the brute force. It's fine as a first answer, but the point of the question is detecting overflow **before** it happens, as you would in a language like C, Java or Go where an overflowing integer silently wraps around.

---

## L1 · Reverse a 32-bit integer

```ts
export function reverseInteger(x: number): number;
```

- `x` is an integer from `-2^31` to `2^31 - 1`. Otherwise throw a `RangeError`.
- Return `x` with its digits reversed and the same sign. Leading zeros in the result disappear (`120` becomes `21`).
- If the reversed value is outside `[-2^31, 2^31 - 1]`, return `0`.
- Don't return `-0`. Reversing `0` gives `0`.

```ts
reverseInteger(123);         // 321
reverseInteger(-123);        // -321
reverseInteger(120);         // 21
reverseInteger(1534236469);  // 0   (9646324351 doesn't fit in 32 bits)
```

## L2 · 64-bit, with the overflow check done properly

```ts
export function reverseInteger64(x: bigint): bigint;
```

- Same idea for **signed 64-bit** integers: `x` is a `bigint` from `-2^63` to `2^63 - 1`. Otherwise throw a `RangeError`.
- Return the reversed value, or `0n` if it doesn't fit in signed 64-bit.
- Be careful with `-2^63`: its absolute value doesn't fit in signed 64-bit, but its reversal does.
- `bigint` can't overflow in JavaScript, so you could reverse first and check afterwards. Instead, write the check **before** each `result * 10n + digit` step, using the limit divided by 10, as you would with a real 64-bit `long`. The tests can't see how you did it, but the solution walk-through can.

```ts
reverseInteger64(1234567890123456789n);   // 9876543210987654321n doesn't fit → 0n
reverseInteger64(-9223372036854775808n);  // -8085774586302733229n
reverseInteger64(1000000000000000000n);   // 1n
```

## L3 · Palindrome number

```ts
export function isPalindromeNumber(x: number): boolean;
```

- Return `true` if `x` reads the same forwards and backwards in decimal.
- `x` is an integer from `-2^31` to `2^31 - 1`. Otherwise throw a `RangeError`.
- Negative numbers are never palindromes (`-121` backwards is `121-`).
- Use arithmetic only, and **reverse only half of the number**, so nothing can overflow even in a language with 32-bit integers.

```ts
isPalindromeNumber(121);  // true
isPalindromeNumber(-121); // false
isPalindromeNumber(10);   // false
isPalindromeNumber(0);    // true
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
