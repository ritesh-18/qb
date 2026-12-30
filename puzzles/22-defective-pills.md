# 22 · Find the bottle of heavier pills with one weighing

## The puzzle

You have 20 bottles of pills. In 19 bottles, every pill weighs 1.0 gram. In one bottle, every pill weighs 1.1 grams. All bottles have plenty of pills, and the pills look identical.

You have an accurate digital scale (it shows the exact weight, not just "heavier" or "lighter"). You may use it **only once**.

How do you find the bottle with the heavy pills?

## Hints

<details><summary>Hint 1</summary>

If you put one pill from every bottle on the scale, you'd learn that one of them is heavy, but not which one. You need each bottle to leave a different "fingerprint" on the total.

</details>

<details><summary>Hint 2</summary>

You can take different numbers of pills from different bottles.

</details>

<details><summary>Hint 3</summary>

If you take 7 pills from the heavy bottle, how much extra weight shows up on the scale?

</details>

## Solution

<details><summary>Show the solution</summary>

**Method.** Number the bottles 1 to 20. Take 1 pill from bottle 1, 2 pills from bottle 2, 3 from bottle 3, and so on, up to 20 pills from bottle 20. Put all of them on the scale together and weigh once.

**What the weight should be if all pills were normal.** Total pills = 1 + 2 + ... + 20 = 20 × 21 ÷ 2 = **210 pills**. At 1.0 gram each, that's **210 grams**.

**What you actually see.** If bottle `k` is the heavy one, you've got `k` pills that each weigh 0.1 g extra. So the scale shows 210 + 0.1k grams.

**Read off the answer.**

bottle number = (measured weight − 210) ÷ 0.1

| Heavy bottle | Pills from it | Extra weight | Scale shows |
| --- | --- | --- | --- |
| 1 | 1 | 0.1 g | 210.1 g |
| 2 | 2 | 0.2 g | 210.2 g |
| 7 | 7 | 0.7 g | 210.7 g |
| 15 | 15 | 1.5 g | 211.5 g |
| 20 | 20 | 2.0 g | 212.0 g |

For example, if the scale reads 210.7 g, the extra is 0.7 g, so bottle 7 is the heavy one.

**Small improvement.** You can take 0 pills from bottle 20 (and 1 to 19 from the others). If the scale shows exactly 190 g with no extra, bottle 20 is the heavy one. That saves 20 pills, which matters if pills are expensive.

**Why it works.** Each bottle contributes a different number of pills, so each possible heavy bottle produces a different extra weight. The single number on the scale points to exactly one bottle. In coding terms, you've given each bottle a unique ID and encoded it in the weight.

I checked the totals with a script: the normal total is 210 g, and with bottle 7 heavy it's 210.7 g.

</details>

## Why it's asked, and what they look for

This puzzle is about **encoding information** so that one measurement tells you a lot. The same idea appears in:

- Hashing and checksums, where one number summarises many inputs.
- The poisoned-wine puzzle, where each bottle gets a binary code across testers.
- Designing metrics: one counter with tagged dimensions instead of twenty separate checks.

The interviewer looks for:

- Seeing that "one pill from each bottle" loses information.
- Making each bottle's contribution distinct.
- Doing the sum 1 + ... + 20 = 210 correctly and quickly.
- Spotting the "take 0 from the last bottle" optimisation, which shows you think about cost.

## How to talk through it in the interview

1. **Clarify the scale.** "It's a digital scale with exact weights, not a balance? And I can use it only once?" This matters a lot. With a balance scale, the puzzle is different.
2. **Explain the problem with the obvious approach.** "Equal pills from each bottle only tells me something is heavy, not which."
3. **Propose distinct counts.** "Take k pills from bottle k. Then the excess weight is 0.1 × k."
4. **Do the arithmetic.** 210 g expected. Excess ÷ 0.1 = bottle number.
5. **Mention the tweak** (0 from one bottle) and edge cases like scale precision. If the scale only reads to whole grams, the method fails, because 0.1 g differences won't show.

## Variants

1. **Any number of bottles could be heavy (zero or more).** Take 1, 2, 4, 8, ... pills (powers of two) from bottles 1, 2, 3, 4, ... The excess weight ÷ 0.1 is a number whose binary digits tell you exactly which bottles are heavy. For 20 bottles that needs up to 2¹⁹ pills from the last bottle, so it only works if bottles are huge. This is the same binary idea as the poisoned-wine puzzle.

2. **You don't know if the odd pills are heavier or lighter, only that they weigh 0.1 g different.** Use the same 1 to 20 method. If the scale reads 210 + 0.1k, bottle k is heavy. If it reads 210 − 0.1k, bottle k is light. The sign tells you which.

3. **10 bottles, odd pills weigh 1.2 g instead of 1.1 g.** Take k pills from bottle k: normal total is 55 g. Bottle number = (weight − 55) ÷ 0.2.

## Practise it

- Explain the method in under 60 seconds, with the 210 calculation.
- Redo it for 10 bottles and 15 bottles. (Normal totals: 55 g and 120 g.)
- Work through variant 1 for 4 bottles with pills 1, 2, 4, 8, and decode a reading of 15.5 g. (Normal total 15 g, excess 0.5 g, which is 5 = 1 + 4, so bottles 1 and 3 are heavy.)
