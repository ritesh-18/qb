# 12 · Birthday Paradox

## The puzzle

How many people do you need in a room for there to be a better than 50 % chance that at least two of them share a birthday?

Assume 365 days in a year (ignore 29 February), and that every birthday is equally likely and independent.

Follow-up: how many people do you need for a better than 50 % chance that someone shares **your** birthday?

## Hints

<details><summary>Hint 1</summary>

"At least two share" is hard to count directly. Its opposite, "everyone has a different birthday", is easy. Work out that, then subtract from 1.

</details>

<details><summary>Hint 2</summary>

Add people one at a time. The first person can have any birthday. The second must avoid 1 day: probability 364/365. The third must avoid 2 days: 363/365. Keep multiplying.

</details>

<details><summary>Hint 3</summary>

The number of pairs grows much faster than the number of people. With n people there are n(n − 1)/2 pairs, and each pair is a chance for a match.

</details>

## Solution

<details><summary>Show the solution</summary>

**Answer: 23 people give a 50.7 % chance of a shared birthday.**

**Step 1: the complement.** Let P(n) be the chance that all n people have different birthdays.

P(n) = (365/365) × (364/365) × (363/365) × ... × ((365 − n + 1)/365)

The chance of at least one shared birthday is 1 − P(n).

**Step 2: compute.** I computed this with a short script:

| People (n) | Chance of a shared birthday |
|---|---|
| 10 | 11.7 % |
| 20 | 41.1 % |
| 22 | 47.6 % |
| **23** | **50.7 %** |
| 30 | 70.6 % |
| 40 | 89.1 % |
| 50 | 97.0 % |
| 57 | 99.0 % |
| 70 | 99.9 % |

So 22 people is just below 50 % and 23 is just above.

**Step 3: why it is so few.** People compare their own birthday with the year, which feels like "23 out of 365". But a match can happen between any pair. 23 people make 23 × 22 / 2 = 253 pairs. Each pair has a 1/365 chance of matching. With 253 chances, a match becomes likely.

**The quick approximation.** For N equally likely values, a 50 % chance of a collision needs about

n ≈ 1.18 × √N

For N = 365: 1.18 × 19.1 ≈ 22.5, so about 23. This formula is the one to remember for engineering use.

**Follow-up: sharing your birthday.** Now each other person matches you with probability 1/365, independently. The chance that none of n people match you is (364/365)ⁿ. Setting this below 0.5 gives **n = 253 other people**. Much larger, because now only the pairs that include you count, and there are only n of those.

</details>

## Why it's asked, and what they look for

This is asked in data science, AI engineer, and backend interviews because it is the maths behind **hash collisions**. Interviewers look for:

- **The complement trick.** Computing "no match" instead of "at least one match" is a core probability habit.
- **Pairs, not people.** Spotting that pairs grow as n² is the key insight.
- **The engineering link.** Strong candidates connect it to real systems:
  - **Random IDs:** with 32-bit random IDs (about 4.3 billion values), you hit a 50 % collision chance after only about 77,000 IDs. That is why systems use 64-bit IDs or 122-bit random UUIDs.
  - **Hash tables:** collisions start early, long before the table is full.
  - **Short URLs or coupon codes:** a 6-character code space sounds large, but collisions arrive at roughly the square root of the space.
  - **Deduplication by hash** in a data pipeline or an embedding cache: the size of the hash decides how safe it is.

## How to talk through it in the interview

1. "I'll compute the chance that everyone's birthday is different, then subtract from 1."
2. Write the product formula. Say you'd compute it, and that the crossover is at 23.
3. "The reason it's small is pairs: 23 people give 253 pairs."
4. Give the √N approximation.
5. Link to hashing: "This is why 32-bit random IDs collide after about 77k items."

If you can't remember 23, the approximation gets you close and shows understanding, which matters more.

## Variants

1. **What is the chance for 70 people?** About 99.9 %.
2. **How many random 32-bit IDs before a 50 % chance of a collision?** About 1.18 × √(2³²) = 1.18 × 65,536 ≈ 77,000. For 64-bit IDs it is about 5 billion.
3. **Does uneven birthday distribution change it?** Uneven distributions (more births in some months) make a match more likely, not less. So 23 is the worst case; real rooms need the same or fewer.

## Practise it

1. Write the formula for P(n) from memory and compute P(5) by hand. (1 − P(5) is about 2.7 %.)
2. Explain why 23 is small using the pairs argument, in under 30 seconds.
3. Write a TypeScript function that finds the smallest n for a given N and target probability. Check it returns 23 for N = 365 and 0.5.
4. Use the √N rule to answer: "We generate 8-character lowercase alphanumeric codes (36⁸ values). Roughly when do we expect a 50 % chance of a collision?" (√(36⁸) = 36⁴ ≈ 1.68 million, times 1.18 is about 2 million codes.)
