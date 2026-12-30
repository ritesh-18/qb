# 05 · 3-Litre and 5-Litre Jugs: Measure 4 Litres

## The puzzle

You have a 3-litre jug, a 5-litre jug and an unlimited tap. The jugs have no markings, so you can only know an amount when a jug is completely full or completely empty.

The only moves are:

- Fill a jug to the top from the tap.
- Empty a jug completely.
- Pour from one jug into the other until the first is empty or the second is full.

How do you get exactly 4 litres in the 5-litre jug? What is the fewest number of moves?

## Hints

<details><summary>Hint 1</summary>

Write the state as (litres in the 3-litre jug, litres in the 5-litre jug). You start at (0, 0). What states can you reach in one move? In two?

</details>

<details><summary>Hint 2</summary>

4 = 5 − 1. If you could get 1 litre of space left in the 5-litre jug... or 4 = 3 + 1. Can you make 1 litre somewhere? Or 2 litres?

</details>

<details><summary>Hint 3</summary>

Fill the 5-litre jug and pour into the 3-litre jug. What is left in the 5-litre jug?

</details>

## Solution

<details><summary>Show the solution</summary>

**Answer: 6 moves.** States are written as (3-litre jug, 5-litre jug).

| Move | Action | State |
|---|---|---|
| 0 | Start | (0, 0) |
| 1 | Fill the 5 | (0, 5) |
| 2 | Pour the 5 into the 3 | (3, 2) |
| 3 | Empty the 3 | (0, 2) |
| 4 | Pour the 5 into the 3 | (2, 0) |
| 5 | Fill the 5 | (2, 5) |
| 6 | Pour the 5 into the 3 until the 3 is full (1 litre fits) | (3, 4) |

The 5-litre jug now holds 4 litres.

The idea: 5 − 3 = 2 gives you 2 litres. Store the 2 in the small jug. Then the small jug has room for only 1 more, so pouring a full 5 into it leaves 5 − 1 = 4.

**The other route (8 moves).** Start by filling the 3 instead:

(3, 0) → (0, 3) → (3, 3) → (1, 5) → (1, 0) → (0, 1) → (3, 1) → (0, 4).

That is 3 + 3 − 5 = 1, then 1 + 3 = 4. It works, but takes 8 moves. A breadth-first search (BFS) over all states confirms 6 is the minimum. BFS explores all states reachable in 1 move, then 2, and so on, so the first time it reaches the goal is the shortest path. I ran one in a short script to check.

**Why it is possible at all: the gcd rule.** Every move keeps the total amount of water as a combination 3x + 5y for whole numbers x and y (positive for fills, negative for emptying). So you can only ever measure multiples of gcd(3, 5) = 1. Since gcd is 1, every whole amount from 1 to 5 is reachable. In general, with jugs a and b you can measure c litres if and only if c is a multiple of gcd(a, b) and c ≤ max(a, b) (or c ≤ a + b if you can use both jugs together). This is Bézout's identity.

</details>

## Why it's asked, and what they look for

It became famous from the film *Die Hard with a Vengeance*, and it is common in campus interviews. Interviewers look for:

- **State modelling.** Writing the state as a pair (a, b) turns a word puzzle into a graph search. This is exactly the skill used to model real systems as state machines.
- **Search thinking.** "I can BFS over states" is the strong SDE answer, because it also proves the minimum and works for any jug sizes.
- **An invariant for the impossible case.** If they ask "can you measure 4 litres with 6 and 9 litre jugs?", the gcd rule answers it in seconds.

At SDE-2 level, this sometimes turns into a coding question: "write a function that returns the shortest sequence of moves", which is LeetCode-style "Water and Jug Problem" plus path reconstruction.

## How to talk through it in the interview

1. "Let me write each state as (small, big). Start (0, 0), goal is big = 4."
2. "Six moves are possible from any state: fill either, empty either, pour either way."
3. "4 is 5 minus 1, so I need the small jug to have exactly 1 litre of space. That means it should hold 2. I can get 2 as 5 minus 3."
4. Walk the table.
5. Mention the gcd rule and the BFS check: "If you want to prove 6 is minimal, BFS over the at most 4 × 6 = 24 states."

## Variants

1. **4-litre and 9-litre jugs, measure 6.** Possible, since gcd(4, 9) = 1. Shortest is 8 moves: fill 9 → pour into 4 (4, 5) → empty 4 → pour (4, 1) → empty 4 → pour (1, 0) → fill 9 (1, 9) → pour into 4 until full: (4, 6).
2. **6-litre and 9-litre jugs, measure 4.** Impossible. gcd(6, 9) = 3, and 4 is not a multiple of 3.
3. **3 and 5, measure 1 litre.** 4 moves: fill 3, pour into 5, fill 3, pour into 5 until full. The 3-litre jug now holds 1.

## Practise it

1. Solve the 6-move version on paper from memory.
2. State the gcd rule in one sentence, and use it on (6, 10) to measure 3. (Answer: impossible, gcd is 2.)
3. Write a BFS in TypeScript that takes (a, b, target) and returns the shortest list of moves, or null if impossible. Test it on (3, 5, 4), (4, 9, 6) and (6, 9, 4).
4. Explain in two sentences why BFS gives the shortest path but DFS might not.
