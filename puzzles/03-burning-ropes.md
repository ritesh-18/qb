# 03 · Measure 45 Minutes with Two Burning Ropes

## The puzzle

You have two ropes and a lighter. Each rope takes exactly 60 minutes to burn from one end to the other. But the ropes burn unevenly: one half of a rope might burn in 5 minutes and the other half in 55. The two ropes are not identical either.

You cannot cut the ropes usefully (since the burn rate is uneven, half the length is not half the time). You have no clock.

How do you measure exactly 45 minutes?

## Hints

<details><summary>Hint 1</summary>

You are allowed to light a rope at both ends at the same time. If you do, how long does it take to burn out completely?

</details>

<details><summary>Hint 2</summary>

A rope lit at both ends burns out in 30 minutes, whatever its unevenness. Now think: what do you need left at minute 30 to get 15 more minutes?

</details>

<details><summary>Hint 3</summary>

At minute 30, you want a rope with exactly 30 minutes of burn left on it. Then light it at its other end too.

</details>

## Solution

<details><summary>Show the solution</summary>

**Key fact: a rope lit at both ends burns out in exactly half its remaining time.**

Why? The two flames move towards each other. Whatever the uneven rates, at every moment both flames are burning, so the "minutes of rope" left goes down at 2 per minute instead of 1. A rope with T minutes of burn left, lit at both ends, is gone in T/2 minutes. The two flames will meet somewhere that is not usually the middle, but it does not matter where.

**Steps:**

| Time | Action | Rope A (time left) | Rope B (time left) |
|---|---|---|---|
| 0 | Light A at both ends. Light B at one end. | 60, burning at 2 per minute | 60, burning at 1 per minute |
| 30 | A burns out. Immediately light B's other end. | 0 | 30, now burning at 2 per minute |
| 45 | B burns out. | 0 | 0 |

When rope B burns out, exactly 45 minutes have passed.

**Why the timing at minute 30 is exact.** Rope B has been burning from one end for 30 minutes. Whatever part of it has gone, the remaining part takes exactly 30 minutes to burn from one end, because the whole rope is 60. Lighting the other end halves that to 15 minutes.

</details>

## Why it's asked, and what they look for

This is a short puzzle, often used as a warm-up. Interviewers look for:

- **Questioning assumptions.** Most people get stuck because they assume a rope must be lit at one end. The good candidates ask "can I light it at both ends?" or "can I light it in the middle?"
- **Using invariants.** The key insight is that "total remaining burn time" is what matters, not length. The uneven burning is a distraction.
- **Working backwards.** "I need 15 minutes at the end. 15 is half of 30. So I need a rope with 30 minutes left at the half-hour mark."

There is a gentle engineering parallel: reasoning about remaining budget (a timeout or a rate-limit window) instead of the shape of how it was spent.

## How to talk through it in the interview

1. Restate: "Two ropes, 60 minutes each, uneven, no clock, need 45 minutes."
2. Clarify: "Can I light a rope at both ends? Can I light both ropes at the same time?" Usually yes to both.
3. "If I light a rope at both ends, the total burn time remaining drops at twice the speed, so it burns out in 30 minutes. The meeting point won't be the middle, but the time will be exact."
4. "45 = 30 + 15. I can get 30 from rope A at both ends. For 15, I need half of 30, so rope B must have 30 left at that point. Lighting B at one end from the start does that."
5. Walk the table.

Common slip: saying "cut the rope in half". Cutting does not work, because half the length is not half the time.

## Variants

1. **Measure 15 minutes with two ropes.** Do the same steps. The time between rope A burning out (minute 30) and rope B burning out (minute 45) is exactly 15 minutes.
2. **Measure 30 minutes with one rope.** Light it at both ends.
3. **Measure 52.5 minutes with three ropes.** At 0, light A at both ends and B at one end. Light C at one end too. At 30, A burns out: light B's other end. At 45, B burns out. C has now burned for 45 minutes from one end, so it has 15 left: light C's other end. It burns out 7.5 minutes later, at 52.5. (The gap from 45 to 52.5 also gives you 7.5 minutes.)

## Practise it

1. Explain out loud, in under 30 seconds, why a rope lit at both ends takes 30 minutes even though it burns unevenly.
2. Draw the timing table from memory.
3. Solve variant 3 yourself before reading the answer, using a table with "time left" for each rope.
4. Make up your own target (for example 75 minutes with two ropes, or 37.5 with three) and decide if it is possible.
