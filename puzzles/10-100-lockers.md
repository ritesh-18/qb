# 10 · 100 Lockers Toggled by 100 Students

## The puzzle

A school corridor has 100 lockers, numbered 1 to 100, all closed. 100 students walk past one after another.

- Student 1 opens every locker.
- Student 2 toggles every 2nd locker (2, 4, 6, ...). "Toggle" means open it if closed, close it if open.
- Student 3 toggles every 3rd locker (3, 6, 9, ...).
- And so on. Student k toggles every kth locker.
- Student 100 toggles only locker 100.

After all 100 students have passed, which lockers are open, and how many?

## Hints

<details><summary>Hint 1</summary>

Pick one locker, say locker 12. Which students touch it? Student k touches locker 12 exactly when k divides 12.

</details>

<details><summary>Hint 2</summary>

A locker ends up open if it was toggled an odd number of times. So you need the lockers with an odd number of divisors.

</details>

<details><summary>Hint 3</summary>

Divisors usually come in pairs: for 12, (1, 12), (2, 6), (3, 4). When does a number have a divisor without a partner?

</details>

## Solution

<details><summary>Show the solution</summary>

**Answer: 10 lockers are open: 1, 4, 9, 16, 25, 36, 49, 64, 81 and 100 (the perfect squares).**

**Step 1: who touches a locker.** Student k touches locker n if and only if k is a divisor of n. So locker n is toggled once for each divisor of n.

**Step 2: open or closed.** Every locker starts closed. After an odd number of toggles it is open; after an even number it is closed.

**Step 3: divisors come in pairs.** If d divides n, then n/d also divides n. So divisors pair up as (d, n/d).

| Locker | Divisor pairs | Number of divisors | Final state |
|---|---|---|---|
| 12 | (1, 12), (2, 6), (3, 4) | 6 | Closed |
| 16 | (1, 16), (2, 8), (4, 4) | 5 (4 counted once) | Open |
| 30 | (1, 30), (2, 15), (3, 10), (5, 6) | 8 | Closed |
| 36 | (1, 36), (2, 18), (3, 12), (4, 9), (6, 6) | 9 | Open |
| 7 | (1, 7) | 2 | Closed |

The only way to get an odd count is when one pair has both numbers equal, d = n/d, which means n = d². That happens exactly when n is a perfect square.

**Step 4: count the squares up to 100.** 1², 2², ..., 10². That is 10 lockers.

**Small case check (10 lockers, 10 students).**

| Locker | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Toggles (divisor count) | 1 | 2 | 2 | 3 | 2 | 4 | 2 | 4 | 3 | 4 |
| Final | Open | Closed | Closed | Open | Closed | Closed | Closed | Closed | Open | Closed |

Open: 1, 4, 9. Exactly the squares up to 10.

I also simulated all 100 students in a short script. It gave the same 10 lockers.

</details>

## Why it's asked, and what they look for

This is common in campus interviews and as a quick puzzle in DSA rounds. Interviewers check:

- **Changing the point of view.** Simulating student by student is slow and messy. The insight is to look at one locker and ask who touches it. Switching from "per actor" to "per object" is a habit that helps in system design too (for example, thinking per user instead of per request).
- **Small cases.** Writing out 10 lockers shows the pattern quickly. Interviewers like candidates who do this without being told.
- **A clean proof.** The divisor-pairing argument is short and complete.

It also turns into a coding question: "return the number of open lockers for n" has an O(1) answer, ⌊√n⌋ (LeetCode "Bulb Switcher").

## How to talk through it in the interview

1. "Let me look at a single locker. Student k touches locker n only when k divides n."
2. "So locker n is toggled once per divisor. It ends open if the divisor count is odd."
3. "Divisors come in pairs (d, n/d). The count is odd only if some d equals n/d, so n is a perfect square."
4. "Squares up to 100: 1, 4, 9, ..., 100. Ten lockers."
5. Offer the small-case table if they want proof, and mention ⌊√n⌋ for the general case.

## Variants

1. **Which lockers are toggled exactly twice?** Those with exactly 2 divisors, which are the primes. There are 25 primes up to 100.
2. **Which locker is toggled the most times?** The number up to 100 with the most divisors. 60, 72, 84, 90 and 96 each have 12 divisors, which is the most.
3. **n lockers in general (coding).** The answer is ⌊√n⌋. For 1000 lockers, 31 are open, since 31² = 961 ≤ 1000 < 1024 = 32².

## Practise it

1. Write out the 10-locker table yourself before looking.
2. Explain the divisor-pair argument in under 45 seconds.
3. Write a one-line TypeScript function `openLockers(n: number): number` and a brute-force simulation. Compare them for n from 1 to 1000.
4. Solve variant 2 for lockers 1 to 50. (Answer: 48, with 10 divisors. No other locker up to 50 has as many. Confirm it with your script.)
