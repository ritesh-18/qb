# 04 · Four People Cross a Bridge with One Torch

## The puzzle

Four people need to cross a narrow bridge at night.

- The bridge holds at most 2 people at a time.
- They have one torch, and anyone on the bridge must have it. So after each crossing, someone has to bring the torch back.
- The people walk at different speeds: they take 1, 2, 5 and 10 minutes to cross.
- When two people cross together, they move at the slower person's speed.

What is the shortest total time for all four to get across?

## Hints

<details><summary>Hint 1</summary>

The obvious plan is for the fastest person (1 minute) to walk everyone across and come back each time. Work out how long that takes. Can you do better?

</details>

<details><summary>Hint 2</summary>

The 10-minute person is going to cost 10 minutes no matter what. The 5-minute person costs at least 5. What if those two crossed together, so you only pay 10 for both?

</details>

<details><summary>Hint 3</summary>

If 5 and 10 cross together, someone must already be on the far side to bring the torch back. Who should it be?

</details>

## Solution

<details><summary>Show the solution</summary>

**Answer: 17 minutes.**

Call the people A (1), B (2), C (5) and D (10).

**The obvious plan (A escorts everyone): 19 minutes.**

| Step | Move | Time |
|---|---|---|
| 1 | A and D cross | 10 |
| 2 | A returns | 1 |
| 3 | A and C cross | 5 |
| 4 | A returns | 1 |
| 5 | A and B cross | 2 |
| | **Total** | **19** |

The waste: C and D each pay full price separately (5 + 10).

**The better plan: send the two slowest together.**

| Step | Move | Near side | Far side | Time |
|---|---|---|---|---|
| 1 | A and B cross | C, D | A, B | 2 |
| 2 | A returns with the torch | A, C, D | B | 1 |
| 3 | C and D cross together | A | B, C, D | 10 |
| 4 | B returns with the torch | A, B | C, D | 2 |
| 5 | A and B cross | | A, B, C, D | 2 |
| | **Total** | | | **17** |

The trick is step 3: C's 5 minutes is "hidden" inside D's 10. The cost is that B has to cross three times (2 + 2 + 2) instead of once.

**When is this better?** Let the times be a ≤ b ≤ c ≤ d.

- Escort plan: d + a + c + a + b = 2a + b + c + d
- Pair plan: b + a + d + b + b = a + 3b + d

The pair plan wins when a + 3b + d < 2a + b + c + d, which simplifies to **2b < a + c**.

For 1, 2, 5, 10: 2b = 4 and a + c = 6, so the pair plan wins: 17 against 19.

**Why 17 is the minimum.** Four people need at least 3 forward trips and 2 return trips. A computer search over every possible sequence of moves confirms 17 is the best for these times. I ran a short shortest-path search (each state is "who is on which side, and where is the torch") and it returned 17.

</details>

## Why it's asked, and what they look for

It is a short optimisation puzzle that tests:

- **Not stopping at the greedy answer.** Greedy (fastest person escorts) gives 19. A strong candidate asks "is there something better?" instead of submitting it.
- **Finding the real cost driver.** The slowest people are the expensive ones; overlapping them saves time.
- **Generalising.** Deriving the 2b < a + c rule shows you understand why the trick works, not only that it does.

The general version (n people) is a known greedy problem on coding sites: at each step, move the two slowest across using whichever of the two plans is cheaper, until 3 or fewer remain. Some interviewers ask you to code it.

There is also a parallel to batching in systems: grouping two slow jobs in one batch so their latencies overlap instead of adding up.

## How to talk through it in the interview

1. Restate the rules: max 2 on the bridge, torch must go back, pairs move at the slower speed.
2. Give the greedy plan and its cost (19). Say: "This is my baseline."
3. "The 10 and the 5 are expensive. If they cross together, I pay 10 instead of 15. But then someone fast must already be on the far side to return the torch."
4. Build the 5-step table.
5. Give the general rule 2b < a + c to show you can tell when the trick helps.

## Variants

1. **Times 1, 2, 5, 8?** 15 minutes. Pair plan: 2 + 1 + 8 + 2 + 2 = 15. Escort plan: 8 + 1 + 5 + 1 + 2 = 17.
2. **Times 1, 3, 4, 5?** 14 minutes, and here the escort plan wins: 5 + 1 + 4 + 1 + 3 = 14. The pair plan gives 3 + 1 + 5 + 3 + 3 = 15. Check the rule: 2b = 6, a + c = 5, so 2b is not less than a + c.
3. **n people (coding version).** Sort the times. While more than 3 remain, move the two slowest with cost min(a + 2b + d, 2a + c + d), where c and d are the two slowest, then remove them. Finish with 3 people (a + b + c) or 2 people (b) or 1 (a).

## Practise it

1. Write the 5-step table for 1, 2, 5, 10 from memory.
2. Derive 2b < a + c on paper.
3. Solve variant 2 without the rule, then check it with the rule.
4. Code the n-person greedy in TypeScript and test it on [1, 2, 5, 10] (expect 17) and [1, 3, 4, 5] (expect 14).
