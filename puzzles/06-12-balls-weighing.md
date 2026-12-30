# 06 · 12 Balls, One Odd: Find It in 3 Weighings

## The puzzle

You have 12 balls that look identical. Eleven weigh the same. One is different: it is either heavier or lighter, and you do not know which.

You have a balance scale (two pans, no weights). Each weighing tells you one of three things: left is heavier, right is heavier, or they balance.

Using only 3 weighings, find the odd ball and say whether it is heavier or lighter.

## Hints

<details><summary>Hint 1</summary>

Count the possibilities: 12 balls × 2 (heavy or light) = 24 cases. Three weighings with 3 outcomes each give 3 × 3 × 3 = 27 results. So it is possible in principle, but with very little room to spare. Each weighing must split the remaining cases as evenly as possible.

</details>

<details><summary>Hint 2</summary>

First weighing: 4 against 4, with 4 left off. If they balance, the odd ball is among the 4 off the scale, and you now have 8 known-good balls to use as references.

</details>

<details><summary>Hint 3</summary>

If the first weighing tips, you have 8 suspects, but each is only "possibly heavy" or "possibly light", not both. That is 8 cases. For the second weighing, move some balls across pans, swap some out, and keep some in place.

</details>

## Solution

<details><summary>Show the solution</summary>

Number the balls 1 to 12.

**Weighing 1: 1, 2, 3, 4 against 5, 6, 7, 8.**

### Case A: they balance

Balls 1 to 8 are all normal. The odd ball is one of 9, 10, 11, 12 (8 cases: each could be heavy or light).

**Weighing 2: 9, 10, 11 against 1, 2, 3** (1, 2, 3 are known to be normal).

- **Balance:** 12 is the odd ball. **Weighing 3:** 12 against 1. If 12 is heavier, it is heavy; if lighter, it is light.
- **Left heavier:** one of 9, 10, 11 is heavy. **Weighing 3:** 9 against 10. The heavier one is the odd ball. If they balance, 11 is heavy.
- **Left lighter:** one of 9, 10, 11 is light. **Weighing 3:** 9 against 10. The lighter one is the odd ball. If they balance, 11 is light.

### Case B: left side (1 to 4) is heavier

Now either one of 1, 2, 3, 4 is heavy, or one of 5, 6, 7, 8 is light. Balls 9 to 12 are normal. That is 8 cases.

**Weighing 2: 1, 2, 5 against 3, 4, 6.** (7 and 8 are off the scale.)

| Weighing 2 result | What it means | Weighing 3 | Reading |
|---|---|---|---|
| Balance | 1 to 6 are normal, so 7 or 8 is light | 7 against 8 | The lighter one is the odd, light ball. (They cannot balance.) |
| Left heavier | 1 or 2 is heavy, or 6 is light | 1 against 2 | The heavier one is heavy. If they balance, 6 is light. |
| Right heavier | 3 or 4 is heavy, or 5 is light | 3 against 4 | The heavier one is heavy. If they balance, 5 is light. |

Why the "left heavier" row: 3 and 4 moved to the right pan, and 5 moved to the left. If 3 or 4 were heavy, the right would now be heavier. If 5 were light, the left would be lighter. Neither happened, so those are ruled out. What is left: 1 or 2 heavy (still on the left), or 6 light (now on the right).

### Case C: right side (5 to 8) is heavier

This is the mirror image. One of 5 to 8 is heavy or one of 1 to 4 is light. Do the same steps with the roles swapped: weigh 5, 6, 1 against 7, 8, 2, and so on.

### Checking it

I wrote a short script that runs this exact decision tree on all 24 cases (each ball, heavy or light). It found the right ball and the right direction every time.

**Why each step is efficient.** At every weighing, the remaining cases are split into three groups of nearly equal size:

| Stage | Cases left | Split by the weighing |
|---|---|---|
| Before weighing 1 | 24 | 8 / 8 / 8 |
| Before weighing 2 | 8 | 3 / 3 / 2 or 2 / 3 / 3 |
| Before weighing 3 | at most 3 | 1 / 1 / 1 |

</details>

## Why it's asked, and what they look for

This is one of the hardest classic puzzles, and is mostly asked by firms that like puzzles (trading firms, some Microsoft and Goldman Sachs teams). It is asked to see:

- **Information-theoretic thinking.** The strong opening is "24 cases, 27 outcomes, so I need each weighing to split cases into three near-equal groups." That one sentence shows you understand why it is possible and how to design the weighings.
- **Careful case analysis.** It is easy to lose track. Interviewers want you to stay organised, usually with a table.
- **Using known-good items.** Once some balls are proven normal, they become reference weights. This is like using a known-good build or a control group when debugging.

## How to talk through it in the interview

1. Do the counting first: "24 possibilities, 27 outcomes. Tight, so every weighing must split three ways evenly."
2. "4 against 4 with 4 off: each outcome leaves 8 cases."
3. Handle the balance case first, as it is easier. Point out that you now have 8 normal balls.
4. For the tipped case, explain the "move some, swap some, remove some" idea: balls that stay put, balls that switch pans and balls taken off each tell you something different.
5. Use a table for the third weighing. Do not try to hold it all in your head.

If you get stuck in the tipped case, say what you know: "I have 4 possibly heavy and 4 possibly light. I want three groups of about 3." That alone earns credit.

## Variants

1. **13 balls, 3 weighings?** You can always find the odd ball, but you cannot always tell if it is heavy or light (if it is the one never weighed). If you also get one extra ball known to be normal, you can do 13 fully.
2. **What is the most balls for n weighings, with heavy or light unknown?** (3ⁿ − 3) / 2. For n = 3 that is 12; for n = 4 it is 39.
3. **You are told the odd ball is heavier.** Then 3 weighings handle up to 27 balls (3 groups of 9, then 3 of 3, then 1 against 1). See puzzle 07.

## Practise it

1. Do the counting argument out loud in 20 seconds.
2. Write out Case B's table from memory.
3. Work out Case C fully on paper (the mirror case). It is the part people usually skip and then fumble.
4. Get a friend to secretly pick a ball and "heavy" or "light", and answer your weighings honestly. Find it in 3.
