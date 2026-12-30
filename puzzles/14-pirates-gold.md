# 14 · Five Pirates Share 100 Gold Coins

## The puzzle

Five pirates, ranked by seniority A (most senior), B, C, D and E (most junior), find 100 gold coins. They split them using these rules:

1. The most senior pirate still alive proposes how to split the coins.
2. Every living pirate, including the proposer, votes yes or no.
3. If **at least half** vote yes, the plan is carried out and the game ends.
4. Otherwise, the proposer is thrown overboard, and the next most senior pirate makes a new proposal.

Every pirate is perfectly logical, and they all know the others are too. Each pirate's priorities, in order:

1. Stay alive.
2. Get as many coins as possible.
3. If two outcomes give the same coins, prefer the one where someone gets thrown overboard. (They are pirates.)

Coins cannot be split, and pirates cannot make binding side deals.

What should A propose to get the most coins while staying alive?

## Hints

<details><summary>Hint 1</summary>

Do not start with 5 pirates. Start at the end: what happens if only E is left? Then D and E?

</details>

<details><summary>Hint 2</summary>

A pirate will vote yes only if the plan gives them more than they would get if the proposer were thrown overboard. Because of rule 3, "the same" is not enough.

</details>

<details><summary>Hint 3</summary>

Each proposer only needs to buy the cheapest votes: the pirates who would get 0 in the next round. One coin each is enough.

</details>

## Solution

<details><summary>Show the solution</summary>

**Answer: A proposes A = 98, B = 0, C = 1, D = 0, E = 1, and it passes.**

Work backwards from the smallest case. At each stage, write down what everyone would get, then use that to price votes in the stage before.

**Only E is left.** E takes all 100.

**D and E are left.** D needs 1 vote out of 2 (half). D's own vote is enough. D proposes D = 100, E = 0. It passes.

**C, D and E are left.** C needs 2 votes out of 3: their own and one more. If C is thrown over, E gets 0 (from the stage above). So E will vote yes for even 1 coin. C proposes C = 99, D = 0, E = 1.

**B, C, D and E are left.** B needs 2 votes out of 4: their own and one more. If B is thrown over, D gets 0. So 1 coin buys D. B proposes B = 99, C = 0, D = 1, E = 0.

**All five are left.** A needs 3 votes out of 5: their own and two more. If A is thrown over, B's plan applies, where C and E get 0. One coin each buys C and E. A proposes A = 98, B = 0, C = 1, D = 0, E = 1.

| Pirates left | A | B | C | D | E | Votes needed |
|---|---|---|---|---|---|---|
| E | | | | | 100 | 1 of 1 |
| D, E | | | | 100 | 0 | 1 of 2 |
| C, D, E | | | 99 | 0 | 1 | 2 of 3 |
| B, C, D, E | | 99 | 0 | 1 | 0 | 2 of 4 |
| A, B, C, D, E | **98** | **0** | **1** | **0** | **1** | 3 of 5 |

**Check the vote.** A votes yes (98 coins). C votes yes: 1 coin is better than the 0 they would get under B. E votes yes for the same reason. B and D vote no, but 3 out of 5 is enough.

**Why not bribe D instead?** D gets 1 under B's plan. To buy D's vote, A would need to offer 2. That costs more than offering 1 to C or E. A always buys the cheapest votes.

**The pattern.** The proposer keeps almost everything and gives 1 coin to every second pirate below them. I checked the table with a short backward-induction script for 1 to 7 pirates.

</details>

## Why it's asked, and what they look for

This puzzle is popular at trading firms, consulting-style rounds and product companies that like game theory. It tests:

- **Backward induction.** The only way to solve it is to start from the end. Candidates who try to reason forward from 5 pirates go in circles. This is the same thinking as dynamic programming: solve small subproblems, then build up.
- **Careful reading of rules.** "At least half" versus "more than half" changes the answer. The bloodthirsty tie-break also matters. Strong candidates ask about both.
- **Modelling other agents.** Each pirate decides by comparing with their outside option. This is useful when reasoning about incentives in system design (for example, why clients retry aggressively when there is no backoff).

## How to talk through it in the interview

1. Clarify the rules: "At least half, including the proposer? Ties go to throwing overboard? No side deals?"
2. "This looks like backward induction. Let me solve for 1 pirate, then 2, then 3."
3. Build the table row by row, saying the votes needed each time.
4. Say the pricing rule: "A pirate votes yes only if they get strictly more than in the next round, so the cheapest votes are those who get 0 next round."
5. State the answer and check the vote count.

## Variants

1. **Strict majority (more than half) needed.** The answer changes to A = 97, B = 0, C = 1, D = 2, E = 0 (or D = 0, E = 2). With 2 pirates left, D cannot win E's vote and will be thrown over, so D will vote yes for anything from C to survive. Working backwards: C, D, E gives 100, 0, 0; B, C, D, E gives 98, 0, 1, 1; then A must buy two votes, C for 1 coin and either D or E for 2.
2. **6 or 7 pirates, at least half.** With 6 the senior pirate proposes 98, 0, 1, 0, 1, 0 (needs 3 votes). With 7: 97, 0, 1, 0, 1, 0, 1 (needs 4 votes).
3. **What if pirates are not bloodthirsty** (indifferent pirates vote yes)? Then a pirate who gets the same as their outside option votes yes, so 0 coins can buy a vote from someone who would get 0 anyway. For 5 pirates A could then keep 100, as long as enough others would get 0 next round. Ask the interviewer which tie-break applies.

## Practise it

1. Build the 5-row table from memory, out loud.
2. Explain why A does not bribe D, in one sentence.
3. Solve variant 1 on paper before reading its answer.
4. Write a short TypeScript function that does the backward induction for n pirates and c coins, and check that it returns [98, 0, 1, 0, 1] for 5 and 100.
