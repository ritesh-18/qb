# 24 · Handshakes at a party (and the probability twist)

## The puzzle

**Part A.** At a team dinner, 10 people are present. Each person shakes hands with every other person exactly once. How many handshakes happen in total?

**Part B (the reverse).** At another party, there were 66 handshakes, and every pair shook hands exactly once. How many people were there?

**Part C (the twist).** At a third party, people shake hands with some others but not necessarily everyone. Nobody shakes their own hand, and no pair shakes more than once. Prove that at least two people shook the same number of hands.

**Part D (the probability twist).** At a party of 10, each pair decides to shake hands by tossing a fair coin. What is the expected number of handshakes?

## Hints

<details><summary>Hint 1</summary>

For Part A, each handshake involves exactly two people. Count pairs, not people.

</details>

<details><summary>Hint 2</summary>

For Part C, with n people, what's the smallest and largest number of hands one person can shake? Can both extremes happen at the same party?

</details>

<details><summary>Hint 3</summary>

For Part D, think of each possible handshake separately. What's the chance any one of them happens?

</details>

## Solution

<details><summary>Show the solution</summary>

**Part A: 45 handshakes.**

Each of the 10 people shakes 9 hands, which gives 10 × 9 = 90. But each handshake is counted twice (once by each person). So the total is 90 ÷ 2 = **45**.

General formula: with n people, the number of handshakes is the number of pairs:

n(n − 1) / 2, also written C(n, 2) ("n choose 2").

| People | Handshakes |
| --- | --- |
| 5 | 10 |
| 10 | 45 |
| 20 | 190 |
| 50 | 1,225 |

**Part B: 12 people.**

Solve n(n − 1)/2 = 66, so n(n − 1) = 132. Try numbers near √132 ≈ 11.5: 12 × 11 = 132. So **n = 12**.

**Part C: the pigeonhole argument.**

Say there are n people. Each person can shake anywhere from 0 to n − 1 hands. That's n possible values for n people, so it looks like everyone could have a different count.

But 0 and n − 1 can't both happen. If someone shook n − 1 hands, they shook everyone's hand, so nobody can have 0. And if someone shook 0, nobody can have shaken everyone.

So the counts actually fall in either {0, ..., n − 2} or {1, ..., n − 1}. Either way that's only n − 1 possible values for n people. By the **pigeonhole principle** (if you put n items into n − 1 boxes, some box gets two), at least two people have the same count.

**Part D: 22.5 expected handshakes.**

There are 45 possible pairs. Each pair shakes hands with probability 1/2. By linearity of expectation (the expected total is the sum of the expected values of each part, even if the parts aren't independent), the expected number is 45 × 1/2 = **22.5**.

In general: n(n − 1)/4 for a fair coin, or p × n(n − 1)/2 if each pair shakes with probability p.

I checked the table values and the n = 12 answer for Part B with a script.

</details>

## Why it's asked, and what they look for

These look easy, and Part A is. That's the point: the interviewer wants to see you avoid the double-counting mistake (saying 90) and then handle the follow-ups.

- **Part A and B** test basic combinatorics. In engineering, n(n − 1)/2 is the number of connections in a full mesh. Ten microservices that all talk to each other means 45 links to secure and monitor. This is why people use a message bus or service mesh instead of point-to-point connections.
- **Part C** tests proof skills, specifically the pigeonhole principle.
- **Part D** tests linearity of expectation, which is one of the most useful tools in probability puzzles and in analysing randomised algorithms (for example, the expected number of hash collisions).

## How to talk through it in the interview

1. **Part A.** "Each person shakes 9 hands, but that counts every handshake twice, so 90 ÷ 2 = 45. In general, n choose 2."
2. **Part B.** "n(n − 1) = 132. Square root is about 11.5, so try 12 × 11. Yes, 12 people."
3. **Part C.** Say the possible range, then explain why 0 and n − 1 can't both appear, then name the pigeonhole principle.
4. **Part D.** "45 pairs, each with chance 1/2. Expectation adds up, so 22.5."

Mentioning the full-mesh microservices link in Part A is a nice touch for an engineering interview, but keep it short.

## Variants

1. **The couples party.** You and your partner attend a party with 4 other couples (10 people in all). Nobody shakes their own partner's hand. Afterwards you ask the other 9 people how many hands they shook, and get 9 different answers. How many hands did your partner shake?

   **Answer: 4.** The 9 answers must be 0, 1, ..., 8 (8 is the maximum, since nobody shakes their own hand or their partner's). The person who shook 8 shook everyone except their partner, so their partner is the one who shook 0. Remove that couple and repeat: 7 pairs with 1, 6 with 2, 5 with 3. The one left over, who shook 4, must be your partner.

2. **How many diagonals does a polygon with n sides have?** Every pair of corners gives a line: n(n − 1)/2. Subtract the n sides: n(n − 3)/2. A hexagon has 6 × 3 / 2 = 9 diagonals.

3. **Round-robin tournament with 8 teams, each pair plays once. How many matches?** 8 × 7 / 2 = 28.

## Practise it

- Do Parts A and B for 15 people and 105 handshakes. (Answers: 105 and 15.)
- Explain the pigeonhole argument in Part C in under 90 seconds.
- Work through the couples puzzle on paper, drawing the 10 people as dots.
