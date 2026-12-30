# 17 · Mutilated chessboard and dominoes

## The puzzle

A standard chessboard has 8 × 8 = 64 squares. You also have 32 dominoes. Each domino covers exactly two squares that sit next to each other (sharing a side, not just a corner).

Clearly 32 dominoes can cover the full board.

Now cut off two squares at diagonally opposite corners: the top-left and the bottom-right. That leaves 62 squares.

Can you cover the remaining 62 squares exactly with 31 dominoes, with no overlaps and nothing sticking out? If yes, show how. If no, prove it.

## Hints

<details><summary>Hint 1</summary>

Trying arrangements by hand will take forever and can never prove "no". Look for a property that every domino placement keeps the same.

</details>

<details><summary>Hint 2</summary>

A chessboard is coloured. What colours does a single domino cover?

</details>

<details><summary>Hint 3</summary>

What colour are two diagonally opposite corners?

</details>

## Solution

<details><summary>Show the solution</summary>

**Answer: no, it is impossible.**

**Step 1. Every domino covers one white and one black square.** Two squares that share a side always have different colours on a chessboard. So whatever way you place a domino, horizontal or vertical, anywhere on the board, it covers exactly one white and one black square.

**Step 2. So 31 dominoes cover 31 white and 31 black squares.** That's 62 squares, split evenly.

**Step 3. Count the colours on the cut board.** The full board has 32 white and 32 black squares. Diagonally opposite corners are the same colour. (Top-left and bottom-right are both on the long diagonal, and every square on that diagonal has the same colour.) So removing them takes away two squares of one colour.

| | White | Black | Total |
| --- | --- | --- | --- |
| Full board | 32 | 32 | 64 |
| Removed corners | 0 | 2 | 2 |
| Cut board | 32 | 30 | 62 |
| What 31 dominoes need | 31 | 31 | 62 |

(Which colour the corners are depends on how you colour the board. The argument is the same either way.)

**Step 4. Contradiction.** The cut board has 32 squares of one colour and 30 of the other. 31 dominoes would need 31 and 31. So no tiling exists.

```
 X . # . # . # .      X = removed corner
 . # . # . # . #      # and . are the two colours
 # . # . # . # .      Both X squares would have been
 . # . # . # . #      the same colour
 # . # . # . # .
 . # . # . # . #
 # . # . # . # .
 . # . # . # . X
```

I checked the counts with a short script: after removing (0,0) and (7,7), there are 30 squares of one colour and 32 of the other.

**The key idea is an invariant.** An invariant is something that stays the same no matter what moves you make. Here, "each domino covers one of each colour" is the invariant. Once you find it, you don't need to try any arrangements. The counting proves no arrangement can work.

</details>

## Why it's asked, and what they look for

This is a classic proof of impossibility. The interviewer wants to see if you can step back from trial and error and find a structural reason.

In engineering, this is the same habit as:

- Proving a deadlock can't happen because locks are always taken in the same order.
- Showing a migration can't lose rows because a count is preserved at every step.
- Saying "this approach can't work, here's the invariant it breaks" instead of trying fixes for an hour.

They look for:

- Do you try a few placements, notice you keep failing, and then switch to looking for a reason? That switch is the main signal.
- Can you state the invariant in one clear sentence?
- Do you know that "I tried and couldn't" is not a proof?

## How to talk through it in the interview

1. **Clarify.** "Dominoes cover two side-by-side squares. Corners removed are opposite each other on the diagonal. I need an exact cover."
2. **Count first.** "62 squares, 31 dominoes. The count works, so size isn't the problem."
3. **Say why you won't brute force.** "If the answer is no, trying arrangements will never prove it. Let me look for something every domino preserves."
4. **Bring in colour.** "Neighbouring squares are different colours, so each domino covers one black, one white."
5. **Check the corners.** "Opposite corners are the same colour. So I have 32 of one, 30 of the other. Dominoes need 31 and 31. Impossible."
6. **Close the loop.** "So the answer is no, and the proof doesn't depend on how I place anything."

If you're not sure the corners are the same colour, draw a 4 × 4 board quickly and check. It's fine to do that in front of the interviewer.

## Variants

1. **Remove two squares of different colours, anywhere.** Then a tiling always exists. This is Gomory's theorem. The proof draws a closed path that visits every square once, and cutting it at the two removed squares leaves two paths of even length, each of which can be covered by dominoes in order. A short answer in the interview: "Yes, colour-balance is necessary and, on an 8 × 8 board, also sufficient."

2. **Remove two adjacent corners (top-left and top-right).** These are different colours (the top row has 8 squares, so the corners at the two ends alternate colour). So the colour check passes, and by Gomory's theorem a tiling exists. You can also build one directly: tile the remaining 6 squares of the top row with 3 horizontal dominoes, and tile the other 7 rows with vertical and horizontal dominoes.

3. **Can a 10 × 10 board be tiled with 1 × 4 tetrominoes (straight pieces of four)?** No. Colour the board in 4 colours diagonally, so square (r, c) gets colour (r + c) mod 4. Every 1 × 4 piece covers one of each colour. Count the colours: they are not all 25. Colour 1 appears 26 times and colour 3 appears 24 times, so 25 pieces can't cover them. Same idea, more colours.

## Practise it

- Draw an 8 × 8 board, mark the two corners, and explain the colour argument in under 60 seconds.
- Try variant 2 on paper and actually find a tiling.
- Write one sentence that states the invariant. If you can't say it in one sentence, practise until you can.
