# 07 · 8 Balls, One Heavier: Find It in 2 Weighings

## The puzzle

You have 8 balls that look identical. Seven weigh the same and one is slightly heavier. You have a balance scale with two pans and no weights.

Find the heavy ball using the balance only twice.

## Hints

<details><summary>Hint 1</summary>

Most people start with 4 against 4. That leaves 4 suspects after one weighing, and 4 suspects cannot be settled in one more weighing. Try a different split.

</details>

<details><summary>Hint 2</summary>

A balance has three outcomes, not two: left heavy, right heavy, or balanced. The balls you leave off the scale are tested too, because "balanced" tells you the heavy ball is among them.

</details>

<details><summary>Hint 3</summary>

Split the 8 balls into three groups: 3, 3 and 2.

</details>

## Solution

<details><summary>Show the solution</summary>

Number the balls 1 to 8.

**Weighing 1: 1, 2, 3 against 4, 5, 6.** Leave 7 and 8 off.

| Result | Heavy ball is in | Weighing 2 | Reading |
|---|---|---|---|
| Left heavier | 1, 2, 3 | 1 against 2 | Heavier one is it. If they balance, it is 3. |
| Right heavier | 4, 5, 6 | 4 against 5 | Heavier one is it. If they balance, it is 6. |
| Balance | 7, 8 | 7 against 8 | Heavier one is it. (They cannot balance.) |

Every case finishes in exactly 2 weighings.

```mermaid
flowchart TD
    W1["Weigh 1,2,3 vs 4,5,6"] -->|left heavy| L["Weigh 1 vs 2"]
    W1 -->|right heavy| R["Weigh 4 vs 5"]
    W1 -->|balance| B["Weigh 7 vs 8"]
    L -->|left| r1["1"]
    L -->|right| r2["2"]
    L -->|balance| r3["3"]
    R -->|left| r4["4"]
    R -->|right| r5["5"]
    R -->|balance| r6["6"]
    B -->|left| r7["7"]
    B -->|right| r8["8"]
```

**Why 4 against 4 fails.** After 4 against 4, you know which side has the heavy ball, but you have 4 suspects. One weighing has 3 outcomes, and 4 suspects cannot be split into 3 groups of at most 1. So you would need a third weighing.

**The counting argument.** Each weighing has 3 outcomes. Two weighings give 3 × 3 = 9 possible results. You have 8 possible answers, and 8 ≤ 9, so 2 weighings can be enough. One weighing gives only 3 results, which is fewer than 8, so 1 is not enough. The 3-3-2 split works because each outcome leaves at most 3 suspects, which one weighing can always handle.

I checked the decision tree with a short script, placing the heavy ball in each of the 8 positions. It identified the right ball every time.

</details>

## Why it's asked, and what they look for

This is the easy cousin of puzzle 06 and one of the most common puzzle questions in Indian campus and lateral interviews. Interviewers look for:

- **Seeing three outcomes.** Candidates who think in halves (binary search) get 3 weighings. Candidates who see the balance as a three-way test get 2. This is the main insight.
- **A short proof.** "9 outcomes ≥ 8 cases" is a one-line lower-bound argument. It shows you can reason about limits, which is useful in system design too (for example, "how many bits do I need for this ID?").
- **Generalisation.** A strong candidate says "so with n weighings I can handle up to 3ⁿ balls".

## How to talk through it in the interview

1. "A balance has three outcomes, so each weighing can split suspects into three groups."
2. "Two weighings give 9 results, and I have 8 suspects, so it is possible."
3. "Split 3, 3, 2. Whichever group it is in has at most 3 balls, and 3 balls can be solved in one weighing: put two on the scale and keep one off."
4. Walk one branch fully, then say the other branches are the same.
5. Offer the general rule: 3ⁿ balls in n weighings.

## Variants

1. **9 balls in 2 weighings?** Yes. Split 3, 3, 3. This is the maximum for 2 weighings because 3² = 9.
2. **27 balls, one heavier.** 3 weighings: 9 against 9 (leaves 9 suspects), then 3 against 3 (leaves 3), then 1 against 1.
3. **10 balls?** Needs 3 weighings, since 10 > 9. In general, the number of weighings is the smallest n with 3ⁿ ≥ number of balls, which is ⌈log₃ N⌉.

## Practise it

1. Explain out loud why 4 against 4 fails, in under 20 seconds.
2. Draw the decision tree from memory.
3. Solve variant 2 on paper, step by step.
4. Write down the general formula and use it for 100 balls. (Answer: 5 weighings, since 3⁴ = 81 < 100 ≤ 243 = 3⁵.)
