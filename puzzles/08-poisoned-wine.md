# 08 · 1000 Bottles, One Poisoned, 10 Testers

## The puzzle

A king has 1000 bottles of wine for a party. Exactly one bottle is poisoned. Even a single drop of the poison has an effect, but only after about 24 hours. The party is in a little over 24 hours, so there is time for one round of testing only.

You have 10 testers (in some versions they are lab rats, which is a kinder way to tell it). Each tester can taste from as many bottles as you like, and a tiny sip is enough.

How do you find the poisoned bottle with certainty in one round?

## Hints

<details><summary>Hint 1</summary>

After the test, each tester is in one of two states: affected or not. With 10 testers, how many different combinations of results are possible?

</details>

<details><summary>Hint 2</summary>

2¹⁰ = 1024, which is more than 1000. So you need to give each bottle its own unique pattern of testers.

</details>

<details><summary>Hint 3</summary>

Write each bottle number in binary.

</details>

## Solution

<details><summary>Show the solution</summary>

**Number the bottles 1 to 1000 and write each number in 10-bit binary.** (10 bits can hold numbers up to 1023.)

**Assign each tester to one bit position.** Tester 0 is bit 0 (the rightmost bit), tester 1 is bit 1, and so on up to tester 9.

**Tester k sips from every bottle whose bit k is 1.**

Examples:

| Bottle | Binary (bit 9 ... bit 0) | Testers who sip |
|---|---|---|
| 1 | 00 0000 0001 | 0 |
| 2 | 00 0000 0010 | 1 |
| 3 | 00 0000 0011 | 0, 1 |
| 5 | 00 0000 0101 | 0, 2 |
| 500 | 01 1111 0100 | 2, 4, 5, 6, 7, 8 |
| 1000 | 11 1110 1000 | 3, 5, 6, 7, 8, 9 |

**Read the result.** After 24 hours, write 1 for each affected tester and 0 for each unaffected one, in bit order. That binary number is the poisoned bottle.

Example: testers 2, 4, 5, 6, 7 and 8 are affected. Binary 01 1111 0100 = 256 + 128 + 64 + 32 + 16 + 4 = 500. Bottle 500 is poisoned.

**Why it always works.** Each bottle has a different binary number, so each bottle produces a different pattern of affected testers. The only bottle that would produce the observed pattern is the poisoned one.

**Why 10 is the minimum.** With t testers there are 2ᵗ possible result patterns. You need at least 1000 different patterns to tell 1000 bottles apart. 2⁹ = 512 is too few; 2¹⁰ = 1024 is enough. So 10 testers is the least possible, and the binary method reaches it.

A small detail: if you number bottles from 1, the all-zero pattern (no one affected) is unused. You could number them 0 to 999 instead, and then "no one affected" means bottle 0. Either way it fits in 10 bits.

</details>

## Why it's asked, and what they look for

This is popular at Amazon, Microsoft and in many campus drives. Interviewers check:

- **Thinking in bits.** The step from "10 testers, each yes or no" to "10 bits, 1024 patterns" is the core insight. It is the same reasoning as bitmasks, feature flags and how many bits an ID needs.
- **Parallel instead of sequential tests.** Binary search would need 10 rounds (10 days). The binary encoding does all 10 "questions" at once. This is like running independent checks concurrently instead of one after another.
- **Lower bound.** Saying "2⁹ < 1000, so 9 testers cannot work" shows you know the method is optimal.

## How to talk through it in the interview

1. "Only one round, so I can't do binary search over days."
2. "Each tester ends up in 2 states. 10 testers give 2¹⁰ = 1024 combinations. I have 1000 bottles. So if I give each bottle a unique combination, I can decode it."
3. "Unique combinations are just binary numbers. Tester k drinks from bottles with bit k set."
4. Decode one example, like bottle 500.
5. State the lower bound: 9 testers give only 512 patterns.

## Variants

1. **You have time for two rounds (48 hours).** Each tester now has 3 outcomes: affected after round 1, affected after round 2, or never affected. Use base 3: write the bottle number in base 3. Digit 1 means "sip in round 1", digit 2 means "sip in round 2", digit 0 means "never sip". 10 testers can then handle 3¹⁰ = 59,049 bottles. Testers affected in round 1 do not take part in round 2, and they don't need to, because their digit is already known.
2. **How many testers for 1,000,000 bottles in one round?** 20, because 2¹⁹ = 524,288 is too few and 2²⁰ = 1,048,576 is enough.
3. **Two poisoned bottles.** Plain binary fails: the affected testers show the OR of two numbers, which can match many pairs. You need more testers and a different design (a "disjunct" code, from a field called group testing). The honest interview answer is: "Binary breaks because OR loses information. I would need more testers; let me reason about how many pairs there are" (about 499,500 pairs, so at least 19 testers in theory).

## Practise it

1. Write bottle 700 in binary and say which testers sip from it. (700 = 10 1011 1100, so testers 2, 3, 4, 5, 7, 9.)
2. Decode: testers 0, 1 and 9 are affected. Which bottle? (512 + 2 + 1 = 515.)
3. Explain the two-round base-3 variant out loud.
4. Explain in one sentence how this puzzle relates to bitmasks in code.
