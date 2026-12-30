# 19 · Ants on the corners of a triangle

## The puzzle

Three ants sit on the three corners of an equilateral triangle. At the same moment, each ant picks one of the two edges at its corner, at random with equal chance, and starts walking along it at the same speed.

What is the probability that no two ants collide?

Follow-up: what if there are `n` ants on the corners of a regular `n`-sided polygon?

## Hints

<details><summary>Hint 1</summary>

Each ant has 2 choices. How many total outcomes are there for 3 ants? Are they all equally likely?

</details>

<details><summary>Hint 2</summary>

Think of each ant's choice as "clockwise" or "anticlockwise". When does a collision happen?

</details>

<details><summary>Hint 3</summary>

If any two ants are moving in different directions around the triangle, will someone bump into someone? Count the outcomes where nobody does.

</details>

## Solution

<details><summary>Show the solution</summary>

**Answer: 1/4.** The chance of at least one collision is 3/4.

**Step 1. Describe each choice as a direction.** At every corner, one edge goes clockwise and the other goes anticlockwise. So each ant picks C (clockwise) or A (anticlockwise), each with probability 1/2.

**Step 2. Count outcomes.** 3 ants, 2 choices each: 2 × 2 × 2 = 8 outcomes, all equally likely.

**Step 3. When is there no collision?** If all ants go clockwise, they just chase each other round the triangle forever at the same speed. Nobody meets. Same if all go anticlockwise.

If the directions are mixed, some ant going clockwise must be next to some ant going anticlockwise, heading toward each other on the same edge. Here's why: go round the triangle in order. If not everyone has the same direction, somewhere the direction changes from C to A. The ant marked C walks toward the next corner, and the ant at that corner marked A walks back toward the first one. They're on the same edge, walking at each other. Collision.

**Step 4. List them.**

| Ant 1 | Ant 2 | Ant 3 | Collision? |
| --- | --- | --- | --- |
| C | C | C | No |
| A | A | A | No |
| C | C | A | Yes |
| C | A | C | Yes |
| A | C | C | Yes |
| C | A | A | Yes |
| A | C | A | Yes |
| A | A | C | Yes |

2 safe outcomes out of 8. Probability of no collision = 2/8 = **1/4**.

**Generalising to n ants on an n-gon.** Same logic. There are 2ⁿ outcomes, and only "all clockwise" and "all anticlockwise" are safe.

P(no collision) = 2 / 2ⁿ = 1 / 2ⁿ⁻¹

| n | P(no collision) | P(collision) |
| --- | --- | --- |
| 3 | 1/4 | 3/4 |
| 4 | 1/8 | 7/8 |
| 5 | 1/16 | 15/16 |
| 10 | 1/512 | 511/512 |

I checked n = 3, 4 and 5 by listing all outcomes in a script. The counts match.

</details>

## Why it's asked, and what they look for

This is a gentle probability warm-up. It checks:

- Can you set up the sample space correctly (8 equally likely outcomes)?
- Can you translate a physical picture ("ants on edges") into a clean model ("C or A")?
- Do you count the good outcomes instead of the bad ones when that's easier? Here 2 safe cases are much easier to count than 6 collision cases.
- Can you generalise once you've solved the small case?

The generalisation is where interviewers learn the most. A candidate who says "2 out of 2ⁿ" quickly shows they understood the reason, not just the number.

The same thinking shows up in engineering: "all nodes agree on the order" vs "any disagreement causes a conflict". Counting the few consistent states is often easier than counting all the broken ones.

## How to talk through it in the interview

1. **Clarify.** "Each ant picks one of its two edges, 50/50, independently. Same speed. A collision means two ants meet on an edge."
2. **Model it.** "I'll call each choice clockwise or anticlockwise. 8 outcomes."
3. **Find the safe cases.** "If they all go the same way, nobody meets. Any mix means two ants face each other on some edge."
4. **Compute.** "2 out of 8, so 1/4. Collision is 3/4."
5. **Generalise without being asked.** "For n ants on an n-gon it's 2 out of 2ⁿ, which gets tiny fast."

Draw the triangle with arrows. A quick sketch makes the "C next to A means they walk into each other" argument obvious.

## Variants

1. **Ants on a square, but each ant can also choose the diagonal (3 choices each).** Now there are 3⁴ = 81 outcomes. "All clockwise" and "all anticlockwise" are still safe (2 outcomes). The question becomes messier because diagonal walkers may cross in the middle. Most interviewers accept: "the two all-same-direction outcomes are safe; I'd then check the diagonal cases one by one." The point is the method, not a memorised number.

2. **Ants on the 8 corners of a cube, each picking one of 3 edges.** There are 3⁸ = 6,561 outcomes, and the answer depends on what you call a collision, so ask. If only "two ants walk at each other along the same edge" counts, 828 outcomes are safe (about 12.6%). If two ants arriving at the same corner also counts, only 24 are safe (about 0.37%). I got both numbers from a brute-force script. In an interview, the good answer is to define "collision" clearly, set up the count, and say you'd check it with a small program.

3. **100 ants on a 1-metre stick, random directions, each bounces back when two meet. How long until all fall off?** At most 1 metre's worth of walking time. When two ants bounce, it looks exactly like they passed through each other, so you can treat them as ghosts that never interact. Each one falls off within the time it takes to walk the full stick.

## Practise it

- Explain the triangle case in under 60 seconds with a sketch.
- Write the general formula 1/2ⁿ⁻¹ and say aloud why the "2" is on top.
- Try variant 3 and explain the "ghost ants" idea to a friend.
