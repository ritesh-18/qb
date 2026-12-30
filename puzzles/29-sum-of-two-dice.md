# 29 · Probability: two dice sum to 7, expected rolls to get a 6

## The puzzle

Two quick probability questions that often come together.

**Part A.** You roll two fair six-sided dice. What's the probability that they add up to 7? Which total is the most likely?

**Part B.** You roll one fair die again and again until you get a 6. On average, how many rolls does it take?

**Part C (follow-up).** On average, how many rolls of one die until you've seen every face at least once?

## Hints

<details><summary>Hint 1</summary>

For Part A, there are 6 × 6 = 36 equally likely outcomes if you treat the dice as different colours. Count the ones that sum to 7.

</details>

<details><summary>Hint 2</summary>

For Part B, if an event has probability p on each try, how many tries do you expect to need? Think about what happens after the first roll.

</details>

<details><summary>Hint 3</summary>

For Part C, split the process into stages: waiting for the first new face, then the second new face, and so on. Each stage is a Part B problem with a different p.

</details>

## Solution

<details><summary>Show the solution</summary>

### Part A: 1/6, and 7 is the most likely total

Imagine one red die and one blue die. There are 36 equally likely pairs (red, blue). The pairs that sum to 7:

(1,6), (2,5), (3,4), (4,3), (5,2), (6,1): **6 pairs**.

P(sum = 7) = 6/36 = **1/6**.

**Why 7 is the most likely.** Count the ways to make each total:

| Total | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ways | 1 | 2 | 3 | 4 | 5 | 6 | 5 | 4 | 3 | 2 | 1 |

7 is the only total that every value of the first die can reach (whatever the red die shows, exactly one blue value makes 7). So it has the most ways.

**Common mistake.** Treating (3,4) and (4,3) as the same outcome. With unordered pairs, the outcomes aren't equally likely: a double like (3,3) can only happen one way, but (3,4) can happen two ways. Always count ordered pairs.

### Part B: 6 rolls on average

Let E be the expected number of rolls to get a 6.

On the first roll:

- With probability 1/6 you get a 6. Done in 1 roll.
- With probability 5/6 you don't. You've used 1 roll and you're back where you started, so you expect E more.

E = 1 + (5/6) × E
(1/6) × E = 1
**E = 6**

In general, if something succeeds with probability p each try, the expected number of tries is **1/p**. This is the geometric distribution.

The same applies to "expected number of two-dice rolls to get a sum of 7": p = 1/6, so 6 rolls on average.

**A subtle point.** The average is 6, but the chance of getting a 6 within 6 rolls is only 1 − (5/6)⁶ ≈ 66.5%. The distribution has a long tail: sometimes it takes 15 or 20 rolls, which pulls the average up.

### Part C: 14.7 rolls on average

Break it into stages. After you've seen k different faces, the chance the next roll shows a new face is (6 − k)/6. By Part B, the expected wait for that stage is 6/(6 − k).

| Stage | Faces seen so far | P(new face) | Expected rolls |
| --- | --- | --- | --- |
| 1 | 0 | 6/6 | 1 |
| 2 | 1 | 5/6 | 1.2 |
| 3 | 2 | 4/6 | 1.5 |
| 4 | 3 | 3/6 | 2 |
| 5 | 4 | 2/6 | 3 |
| 6 | 5 | 1/6 | 6 |
| **Total** | | | **14.7** |

Expected total = 6 × (1 + 1/2 + 1/3 + 1/4 + 1/5 + 1/6) = 6 × 2.45 = **14.7**.

This is the **coupon collector problem**. For n faces, the expected number of rolls is n × (1 + 1/2 + ... + 1/n), which grows roughly like n × ln(n).

I checked 6/36 = 1/6 and the 14.7 total in a script, and simulated the "two 6s in a row" variant below (about 42 over 200,000 trials).

</details>

## Why it's asked, and what they look for

These are basic probability questions that show up in quant, data science and AI engineering interviews, and sometimes as warm-ups in general SDE rounds.

They check:

- **Counting the sample space correctly** (ordered pairs, 36 outcomes).
- **Expected value with a recursive equation** (the E = 1 + (5/6)E trick), which is the same technique used to analyse retries, backoff and randomised algorithms.
- **Breaking a problem into stages** (coupon collector).

Engineering links: "how many retries until a request succeeds with 90% success per try?" is 1/0.9 ≈ 1.11 on average. "How many random hash keys until every one of n buckets is used?" is coupon collector. Load-testing and caching analysis use the same ideas.

## How to talk through it in the interview

1. **Part A.** "Two distinct dice, 36 ordered outcomes. Six of them sum to 7. So 1/6." Then draw the 1-2-3-4-5-6-5-4-3-2-1 shape.
2. **Part B.** Set up the equation out loud. "Either I get it now, or I've wasted one roll and I'm back at the start." Solve to get 6.
3. **State the general rule** 1/p. Mention the distribution is skewed, so the median is lower than the mean.
4. **Part C.** "Each new face is its own waiting game with a smaller p. Add up the waits." Write the table.

## Variants

1. **Expected rolls to get two 6s in a row.** Let E be the expected rolls from scratch. A known result for "k sixes in a row" is (6ᵏ⁺¹ − 6)/5. For k = 2: (216 − 6)/5 = **42**. You can also set up two equations (from the start, and after one 6) and solve. My simulation gave about 42.

2. **Which is more likely: at least one 6 in 4 rolls of one die, or at least one double 6 in 24 rolls of two dice?** (This is the de Méré problem, from the 1600s.) 1 − (5/6)⁴ ≈ 0.518 versus 1 − (35/36)²⁴ ≈ 0.491. The first is slightly more likely, and only the first is better than an even bet.

3. **Probability that the two dice show different numbers.** 1 − 6/36 = 30/36 = **5/6**.

## Practise it

- Write the table of totals 2 to 12 from memory in under a minute.
- Derive E = 6 with the recursive equation, then derive the 1/p rule for general p.
- Compute the coupon collector answer for a 4-sided die. (Answer: 4 × (1 + 1/2 + 1/3 + 1/4) = 25/3 ≈ 8.33.)
- Try variant 1 by setting up the two equations yourself.
