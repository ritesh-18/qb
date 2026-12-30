# 26 · Rope around the Earth raised by 1 metre

## The puzzle

Imagine a rope tied tightly around the Earth at the equator, lying flat on the ground. Treat the Earth as a perfect sphere, with a circumference of about 40,000 km.

**Part A.** You add 1 metre to the rope's length, and lift it evenly so it floats the same height above the ground all the way round. How high above the ground is it now?

**Part B.** Instead, you want the rope to float exactly 1 metre above the ground all the way round. How much extra rope do you need?

Before calculating, guess. Most people's gut says "almost nothing" for Part A and "thousands of kilometres" for Part B.

## Hints

<details><summary>Hint 1</summary>

The circumference of a circle is C = 2πr, where r is the radius.

</details>

<details><summary>Hint 2</summary>

If the rope floats at height h, it forms a bigger circle with radius r + h. Write its circumference.

</details>

<details><summary>Hint 3</summary>

Subtract the original circumference from the new one. What happens to r?

</details>

## Solution

<details><summary>Show the solution</summary>

**Answers: Part A, about 15.9 cm. Part B, about 6.28 metres.**

**Set up.** Let r be the Earth's radius. The rope on the ground has length C = 2πr.

If the rope floats at height h all the way round, it forms a circle of radius r + h. Its length is:

C' = 2π(r + h) = 2πr + 2πh

So the extra rope needed is:

C' − C = **2πh**

The Earth's radius has disappeared. The extra length depends only on the height, not on how big the circle is.

**Part A.** Extra rope = 1 metre. So 2πh = 1, and h = 1 / (2π) ≈ 0.159 m ≈ **15.9 cm**. That's high enough for a cat to walk under.

**Part B.** Height h = 1 metre. Extra rope = 2π × 1 ≈ **6.28 metres**. Not thousands of kilometres. Just over 6 metres.

| Circle | Extra rope to lift by 1 m | Height from 1 m extra rope |
| --- | --- | --- |
| A football | 6.28 m | 15.9 cm |
| A cricket ground | 6.28 m | 15.9 cm |
| The Earth | 6.28 m | 15.9 cm |
| The Sun | 6.28 m | 15.9 cm |

Same numbers every time, because the radius cancels.

I computed 1/(2π) ≈ 0.15915 and 2π ≈ 6.2832 in a script to confirm the decimals.

**Why intuition fails.** Our gut compares the 1 metre to the 40,000 km and thinks "tiny fraction, tiny effect". But the relationship between circumference and radius is linear: every extra 1 m of radius always adds 2π m of circumference, whether the circle is a coin or a planet.

</details>

## Why it's asked, and what they look for

This puzzle tests whether you trust algebra over instinct. Interviewers watch for:

- Do you guess first and then check, or do you go with the gut answer?
- Do you write the formula instead of trying to plug in 40,000 km and 6,371 km?
- Do you notice that r cancels, and say what that means?

In engineering, this is the habit of thinking about the **marginal** change rather than the total. Example: adding 1 ms of latency to every hop in a 10-hop call chain adds 10 ms whether the baseline is 50 ms or 5 seconds. The baseline doesn't matter for the increment.

## How to talk through it in the interview

1. **Guess out loud, then flag it.** "My gut says the rope barely lifts, but let me actually work it out."
2. **Write the formula.** "Original: 2πr. Lifted by h: 2π(r + h). Difference: 2πh."
3. **Point out the cancellation.** "The Earth's size drops out. That's the surprising part."
4. **Compute both parts.** 1/(2π) ≈ 16 cm, 2π ≈ 6.3 m.
5. **Give a sanity check.** "On a 1-metre-radius circle, lifting by 1 m doubles the radius, adding 2π m. Same 6.28 m. Consistent."

## Variants

1. **A square running track instead of a circle.** You want a rope around a square, 1 m out from every side. The four straight sides each stay the same length, and at each corner you add a quarter-circle of radius 1 m. Four quarter-circles make one full circle: 2π × 1 ≈ 6.28 m extra. Same answer, for any convex shape.

2. **Lift the rope by pulling it up at a single point, like a tent pole, instead of evenly.** With just 1 m of extra rope, the rope would rise much higher at that one point. The answer is roughly 121 metres for a 40,000 km circumference (I solved it numerically in a script), because the two long straight sections leaving the peak lose very little length against the curved ground. You won't usually be asked to compute it exactly in an interview (it needs a numerical solve). Saying "much higher than 16 cm, because the extra length is concentrated in one spot" is enough.

3. **A rope around a cricket ball (radius about 3.6 cm), add 1 m. How high does it float?** Still 1/(2π) ≈ 15.9 cm. Now the rope's radius is about 3.6 + 15.9 ≈ 19.5 cm, so the "circle" is much bigger than the ball. Same maths.

## Practise it

- Explain Part A and Part B in under 90 seconds, including why r cancels.
- Do the square-track variant on paper with a sketch of the corners.
- Think of one engineering example where the baseline doesn't affect the increment, and practise saying it in one sentence.
