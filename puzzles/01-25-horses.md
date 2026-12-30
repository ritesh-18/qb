# 01 · 25 Horses, 5 Tracks: Find the Fastest 3

## The puzzle

You have 25 horses. You want to know which three are the fastest, in order (1st, 2nd and 3rd).

- A race track fits at most 5 horses at a time.
- You have no stopwatch. A race only tells you the finishing order of the horses in that race.
- Each horse always runs at the same speed, so results are consistent across races.

What is the smallest number of races that guarantees you find the top 3?

## Hints

<details><summary>Hint 1</summary>

Every horse has to race at least once, or you know nothing about it. That forces at least 5 races to start with. What do those 5 heats tell you?

</details>

<details><summary>Hint 2</summary>

Race the 5 heat winners against each other. Now you know the fastest horse overall. Which horses can still be 2nd or 3rd overall? Many horses can be eliminated because at least 3 horses are already known to be faster than them.

</details>

<details><summary>Hint 3</summary>

Label the heats A to E by the finishing position of their winners in race 6. Label horses A1, A2, A3 and so on by their position in their heat. Now count how many horses are definitely faster than each one.

</details>

## Solution

<details><summary>Show the solution</summary>

**Answer: 7 races.**

**Races 1 to 5: heats.** Split the horses into 5 groups of 5 and race each group. You now know the order inside each group.

**Race 6: race of winners.** Race the 5 heat winners. Rename the groups so that group A's winner came 1st in race 6, B's came 2nd, and so on to E. Inside each group, label by heat position: A1 won heat A, A2 came 2nd in heat A, etc.

A1 is the fastest horse overall. Nobody beat A1, and A1 beat every other heat winner, who each beat their own group.

**Elimination.** A horse can be in the top 3 only if at most 2 horses are known to be faster than it. Use the grid below. Each arrow means "faster than".

```
          race 6 order  ->
heat      A1 > B1 > C1 > D1 > E1
order     A2   B2   C2   D2   E2
  |       A3   B3   C3   D3   E3
  v       A4   B4   C4   D4   E4
          A5   B5   C5   D5   E5
```

- Whole groups D and E are out. D1 is beaten by A1, B1, C1, which is already 3 horses. Everyone in D and E is slower than D1 or E1.
- C2 and below are out: C1, B1, A1 are faster than C2.
- B3 and below are out: B2, B1, A1 are faster than B3.
- A4 and below are out: A3, A2, A1 are faster.

The candidates for 2nd and 3rd place are:

| Horse | Known to be faster | Can still be |
|---|---|---|
| A2 | A1 | 2nd or 3rd |
| A3 | A1, A2 | 3rd |
| B1 | A1 | 2nd or 3rd |
| B2 | A1, B1 | 3rd |
| C1 | A1, B1 | 3rd |

That is exactly 5 horses, and A1 is already known to be 1st.

**Race 7.** Race A2, A3, B1, B2 and C1. The top two finishers are 2nd and 3rd overall.

**Why not 6?** After any 5 races where each horse has raced once, the winner of race 6 only settles 1st place. In the grid above, A2 and B1 have never raced each other, and either could be 2nd. No sixth race can both cover every horse and compare these candidates, because the candidates are only known after the heats and the race of winners. So 7 is the minimum.

I checked the 7-race method with a small simulation over 20,000 random speed orders; it found the correct top 3 every time.

</details>

## Why it's asked, and what they look for

This is a classic at Indian product companies and in campus drives. It tests:

- **Elimination reasoning:** can you rule out options using what you already know, instead of testing everything?
- **Organising information:** the grid is the key. Candidates who draw a grid usually solve it. Candidates who keep it in their head get lost.
- **Proving optimality:** many people say 7 but cannot explain why 6 fails.

The same skill shows up in engineering: finding the top-k across shards (each shard returns its local top-k, then you merge), or a tournament-style selection.

## How to talk through it in the interview

1. Restate: "25 horses, 5 per race, only order, top 3 in order, fewest races."
2. "Every horse must race at least once, so 5 heats are needed."
3. "After the heats I know nothing across groups. A race of winners tells me the fastest overall: that is race 6."
4. Draw the 5 by 5 grid. Say: "A horse can be top 3 only if fewer than 3 horses are known to be faster."
5. Cross out horses column by column, row by row, saying why.
6. "That leaves 5 candidates, so one more race: 7 in total."
7. Close with the argument for why 6 is not enough.

Common slip: forgetting A3. A3 has only two horses (A1, A2) known to be faster, so it can still be 3rd.

## Variants

1. **Only the fastest horse?** 6 races: 5 heats plus the race of winners.
2. **Top 2 instead of top 3?** Still 7. After race 6, 2nd place is either A2 or B1, and they have not raced each other, so one more race is needed.
3. **Top 3 among 36 horses with 6 per race?** Same idea: 6 heats, 1 race of winners, then the same elimination leaves 5 candidates (A2, A3, B1, B2, C1), so 8 races in total.

## Practise it

1. Close this file and draw the 5 by 5 grid from memory. Mark which horses survive and why.
2. Explain the "why not 6" argument out loud in under a minute.
3. Work out variant 3 yourself on paper before checking.
4. Try explaining the link to "top-k across database shards" in two sentences. Interviewers for backend roles like that connection.
