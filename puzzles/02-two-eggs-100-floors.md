# 02 · Two Eggs and 100 Floors

## The puzzle

You are in a 100-floor building with 2 identical eggs. There is some floor F (between 0 and 100) such that:

- An egg dropped from floor F or below does not break.
- An egg dropped from any floor above F breaks.

A broken egg cannot be reused. An egg that survives can be dropped again, and it is unharmed.

What is the smallest number of drops that guarantees you find F, in the worst case?

## Hints

<details><summary>Hint 1</summary>

With only 1 egg, you have no choice: start at floor 1 and go up one floor at a time. That can take 100 drops. So once your first egg breaks, the second egg must walk floor by floor through the gap.

</details>

<details><summary>Hint 2</summary>

Try jumps of 10 with the first egg: 10, 20, 30 and so on. What is the worst case? Notice the worst case gets worse the higher you go, because you have already spent more drops on the first egg.

</details>

<details><summary>Hint 3</summary>

Suppose you are allowed d drops in total. Make the first jump d floors. If it breaks, the second egg checks the d − 1 floors below. If it survives, you have d − 1 drops left, so the next jump should be d − 1 floors, and so on.

</details>

## Solution

<details><summary>Show the solution</summary>

**Answer: 14 drops.**

**Why fixed jumps are not optimal.** With jumps of 10, the worst case is F = 99: drops at 10, 20, ..., 100 (10 drops; it breaks at 100), then floors 91 to 99 one by one (9 drops). That is 19. The problem is that the last gap costs as much as the first, but you have already used up many drops getting there.

**Balance the worst case.** Say you can afford d drops in total.

- First drop at floor d. If it breaks, test floors 1 to d − 1 with the second egg: d − 1 more drops, d in total.
- If it survives, you have d − 1 drops left. Jump d − 1 floors, to floor d + (d − 1). If it breaks, test the d − 2 floors in between: still d drops in total.
- Keep shrinking the jump by 1 each time.

The total number of floors you can cover is

d + (d − 1) + (d − 2) + ... + 1 = d(d + 1) / 2.

You need d(d + 1) / 2 ≥ 100.

| d | d(d + 1) / 2 |
|---|---|
| 13 | 91 |
| 14 | 105 |

So d = 14.

**The floors to drop the first egg from:**

| Drop | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Floor | 14 | 27 | 39 | 50 | 60 | 69 | 77 | 84 | 90 | 95 | 99 | 100 |

Example: F = 52. First egg survives 14, 27, 39, 50, breaks at 60 (5 drops). Second egg tries 51, 52, 53: survives 51, survives 52, breaks at 53 (3 drops). Total 8, and F = 52.

Worst case example: F = 12. First egg breaks at 14 (1 drop). Second egg tries 1 to 13: survives 1 through 12 and breaks at 13. That is 13 more drops, 14 in total.

**General recurrence.** Let f(e, d) be the most floors you can handle with e eggs and d drops. Drop once: if it breaks you have e − 1 eggs and d − 1 drops for the floors below; if not, e eggs and d − 1 drops for the floors above. So

f(e, d) = f(e − 1, d − 1) + 1 + f(e, d − 1), with f(0, d) = f(e, 0) = 0.

For 1 egg, f(1, d) = d. For 2 eggs this gives d(d + 1) / 2. I checked with a short script: 2 eggs and 100 floors needs 14 drops.

</details>

## Why it's asked, and what they look for

This is a favourite at Google, Amazon and Microsoft, often as a lead-in to dynamic programming (DP). It shows:

- Whether you think about **worst case**, not average case.
- Whether you can spot that **fixed steps are wasteful** and balance the cost.
- Whether you can turn reasoning into a **recurrence**. For SDE roles, the follow-up is often "now write the DP code".

It is close to real engineering problems: searching a sorted range when a failed probe is expensive, like `git bisect` with a limited number of risky test deployments.

## How to talk through it in the interview

1. "With one egg I must go floor by floor. So the second egg is a linear scan of whatever gap is left."
2. "Binary search fails: if I drop at 50 and it breaks, I need up to 49 more drops."
3. "Try steps of 10: worst case 19. The later gaps are too expensive because I've spent drops to get there."
4. "So make each gap one smaller than the last. With d drops, I cover d + (d − 1) + ... + 1 floors."
5. Solve d(d + 1)/2 ≥ 100: d = 14.
6. Offer the recurrence if they want code.

## Variants

1. **3 eggs, 100 floors?** 9 drops. With 3 eggs, f(3, d) = d(d² + 5)/6, so f(3, 8) = 92 and f(3, 9) = 129.
2. **2 eggs, 1000 floors?** 45 drops, since 44 × 45 / 2 = 990 < 1000 and 45 × 46 / 2 = 1035.
3. **Write the DP.** dp[e][f] = min over x of 1 + max(dp[e − 1][x − 1], dp[e][f − x]). This is O(e × f²). Using the f(e, d) form above is faster: increase d until f(e, d) ≥ floors.

## Practise it

1. Derive d(d + 1)/2 ≥ 100 from scratch without looking.
2. Write the 12 drop floors from memory.
3. Code the f(e, d) recurrence in TypeScript and confirm 14 for (2, 100) and 9 for (3, 100).
4. Explain in one sentence why binary search is a bad idea with 2 eggs.
