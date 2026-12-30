# 23 · Pay a worker daily with a gold bar and two cuts

## The puzzle

You hire a worker for 7 days. You've agreed to pay them with a single gold bar, which is marked into 7 equal segments. The worker must receive exactly 1/7 of the bar at the end of every day. So after day 1 they hold 1/7, after day 2 they hold 2/7, and so on, until they hold the whole bar after day 7.

You may cut the bar **only twice**.

How do you pay them correctly every day?

## Hints

<details><summary>Hint 1</summary>

Payment doesn't have to be one-way. You're allowed to take a piece back from the worker in exchange for a bigger one.

</details>

<details><summary>Hint 2</summary>

Two cuts give you three pieces. They don't have to be equal.

</details>

<details><summary>Hint 3</summary>

Which three piece sizes, added in different combinations, can make every number from 1 to 7?

</details>

## Solution

<details><summary>Show the solution</summary>

**Cut the bar into pieces of size 1, 2 and 4** (in units of 1/7 of the bar). Two cuts: one after segment 1, one after segment 3.

```
[ 1 | 2 2 | 4 4 4 4 ]
    ^     ^
  cut 1  cut 2
```

**Daily payments.** The worker should hold k segments at the end of day k.

| End of day | Worker should hold | Action | Worker holds | You hold |
| --- | --- | --- | --- | --- |
| 1 | 1 | Give 1 | 1 | 2, 4 |
| 2 | 2 | Give 2, take back 1 | 2 | 1, 4 |
| 3 | 3 | Give 1 | 1, 2 | 4 |
| 4 | 4 | Give 4, take back 1 and 2 | 4 | 1, 2 |
| 5 | 5 | Give 1 | 1, 4 | 2 |
| 6 | 6 | Give 2, take back 1 | 2, 4 | 1 |
| 7 | 7 | Give 1 | 1, 2, 4 | nothing |

**Why 1, 2, 4?** Each piece is either with the worker or with you. Three pieces, two states each, gives 2³ = 8 combinations, covering totals 0 to 7. Pieces of 1, 2 and 4 are powers of two, so every total from 0 to 7 is a unique combination, just like writing a number in binary.

| Day | Binary (4 2 1) | Pieces with worker |
| --- | --- | --- |
| 1 | 001 | 1 |
| 2 | 010 | 2 |
| 3 | 011 | 1, 2 |
| 4 | 100 | 4 |
| 5 | 101 | 1, 4 |
| 6 | 110 | 2, 4 |
| 7 | 111 | 1, 2, 4 |

Notice that the daily "action" is exactly what happens when you add 1 to a binary counter: flip the lowest bits. I confirmed with a quick script that the subsets of {1, 2, 4} cover every total from 0 to 7.

</details>

## Why it's asked, and what they look for

This is a binary-representation puzzle in disguise. Interviewers like it because:

- It checks if you question a hidden assumption ("payments only go one way").
- It rewards spotting the link to binary, which every engineer should feel at home with.
- It's quick, so it works as a warm-up before a harder puzzle.

The binary idea shows up in real systems: bitmasks for permissions, feature flags stored as bits, and Fenwick trees (binary indexed trees) that break ranges into power-of-two chunks.

## How to talk through it in the interview

1. **Clarify.** "The worker must hold exactly k sevenths at the end of day k. Can I take pieces back?" Usually yes. If not, it's impossible with two cuts, so the question must allow it.
2. **Count options.** "Two cuts, three pieces. Each piece is either mine or theirs, so 8 states. I need 8 totals: 0 to 7. That's tight, so the sizes must be special."
3. **Find the sizes.** "Powers of two: 1, 2, 4. That's binary."
4. **Walk through a few days** using the table, especially day 4, where you swap 1 and 2 for the 4.
5. **Generalise.** "With n cuts I get n + 1 pieces, which covers up to 2ⁿ⁺¹ − 1 days."

## Variants

1. **The job is 15 days, how many cuts?** Pieces 1, 2, 4, 8 cover 0 to 15. That's 4 pieces, so **3 cuts**.

2. **The worker can't give anything back, so payments only go one way.** Then each day you must hand over exactly 1/7 more, and only by giving new pieces. You'd need 7 separate pieces, so 6 cuts.

3. **A balance scale, and you can put weights on both pans. What weights let you measure every whole number of kg from 1 to 40 with as few weights as possible?** 1, 3, 9 and 27 kg. Each weight can be on the left pan, the right pan, or off, so this is balanced base 3 (each digit is −1, 0 or +1). Four weights reach up to 1 + 3 + 9 + 27 = 40.

## Practise it

- Draw the bar, mark the two cuts, and run through all 7 days without the table.
- Do variant 1 for 15 days and write out days 7, 8 and 9 (the big swap happens on day 8).
- Explain the binary link to someone in one sentence.
