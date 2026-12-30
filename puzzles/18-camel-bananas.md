# 18 · Camel carrying bananas across a desert

## The puzzle

You own a camel and 3,000 bananas. You want to sell the bananas in a market 1,000 km away, across a desert.

- The camel can carry at most 1,000 bananas at a time.
- The camel eats 1 banana for every kilometre it walks, whether it is loaded or not. It eats from the load it is carrying.
- You can drop bananas anywhere along the way and pick them up later.

What is the largest number of bananas you can get to the market?

## Hints

<details><summary>Hint 1</summary>

If you just load 1,000 bananas and walk, the camel eats all 1,000 on the way. So you must move the bananas forward in stages, leaving piles along the route.

</details>

<details><summary>Hint 2</summary>

While you have more than 2,000 bananas, moving the whole stock forward 1 km takes 3 loads forward and 2 trips back. That's 5 km of walking, so 5 bananas per kilometre. When does that cost drop?

</details>

<details><summary>Hint 3</summary>

The cost per kilometre drops every time your stock falls to an exact multiple of 1,000. Work out how far you go before the stock drops from 3,000 to 2,000, and then from 2,000 to 1,000.

</details>

## Solution

<details><summary>Show the solution</summary>

**Answer: 533 bananas** (533⅓ if bananas could be split; 533 whole bananas if you count only full ones).

**The cost of moving a pile.** Suppose you have a pile of bananas at some point and want to move all of it 1 km forward. The camel carries 1,000 at a time.

- With more than 2,000 bananas, you need 3 loads. That means 3 trips forward and 2 trips back: 5 km walked per 1 km of progress. Cost: 5 bananas per km.
- With more than 1,000 and up to 2,000, you need 2 loads: 2 forward, 1 back. Cost: 3 bananas per km.
- With 1,000 or fewer, one load, no return. Cost: 1 banana per km.

The smart move is to stop at the exact point where the stock becomes a round thousand, because carrying a partial extra load costs as much walking as a full one.

**Stage 1: 3,000 down to 2,000.** You burn 5 bananas per km. To burn 1,000 bananas takes 1,000 ÷ 5 = **200 km**. You now have 2,000 bananas at the 200 km mark.

**Stage 2: 2,000 down to 1,000.** You burn 3 per km. To burn 1,000 bananas takes 1,000 ÷ 3 = **333⅓ km**. You now have 1,000 bananas at 200 + 333⅓ = 533⅓ km.

**Stage 3: the final run.** One load of 1,000. Distance left: 1,000 − 533⅓ = 466⅔ km. The camel eats 466⅔ bananas. You arrive with 1,000 − 466⅔ = **533⅓ bananas**.

| Stage | From (km) | To (km) | Loads | Cost per km | Bananas at end |
| --- | --- | --- | --- | --- | --- |
| 1 | 0 | 200 | 3 | 5 | 2,000 |
| 2 | 200 | 533⅓ | 2 | 3 | 1,000 |
| 3 | 533⅓ | 1,000 | 1 | 1 | 533⅓ |

```
start                                           market
  |---- 200 km ----|------ 333⅓ km ------|------ 466⅔ km ------|
 3000             2000                  1000                  533⅓
 (5 per km)       (3 per km)            (1 per km)
```

**If bananas must stay whole.** In stage 2, go 333 km instead of 333⅓. That costs 999 bananas, leaving 1,001 at the 533 km mark. You can only carry 1,000, so 1 is left behind. You walk 467 km and arrive with 533. Same answer in whole numbers.

**Why this is the best.** At any point, the cost per km is set by how many loads you need. Going a bit past a "round thousand" point with an extra partial load wastes 2 extra trips per km. Stopping exactly at the round thousand never wastes a trip. So the greedy staging above is optimal.

I checked the stage arithmetic with exact fractions in a script: the stages end at 200 km (2,000 left) and 533⅓ km (1,000 left), and the final count is 1600/3 = 533⅓.

</details>

## Why it's asked, and what they look for

This puzzle checks whether you can break a problem into phases and spot that the "cost per unit of progress" changes at certain thresholds. That's an optimisation mindset you use all the time:

- Batching: sending 1,001 messages in batches of 1,000 costs two round trips, so you'd rather trim to 1,000.
- Capacity planning: an extra server is a step cost, not a smooth one.
- Pagination: fetching 101 rows with a page size of 100 means two calls.

The interviewer looks for:

- Noticing that a single straight trip fails.
- Working out the per-km cost and why it changes.
- Doing the arithmetic carefully and stating the answer with units.
- Handling the fraction sensibly (mention whole bananas).

## How to talk through it in the interview

1. **Clarify the rules.** "Does the camel eat 1 banana per km in both directions? Can I leave piles along the way?" Both are usually yes.
2. **Kill the naive plan.** "One trip of 1,000 bananas: camel eats all 1,000. So I need depots."
3. **Find the cost.** "To move 3,000 bananas 1 km, I need 3 loads. That's 5 km of walking. 5 bananas per km."
4. **Find the thresholds.** "The cost drops when I have 2,000, then 1,000. So I'll stop at those points."
5. **Do the arithmetic out loud,** stage by stage, and write the table.
6. **State the answer and the rounding.** "533⅓, or 533 whole bananas."

If the interviewer pushes, explain why you shouldn't carry a partial fourth load: it adds 2 km of walking per km of progress for little gain.

## Variants

1. **3,000 bananas, 1,000 km, but the camel carries 1,000 and eats 1 per km only when loaded.** The return trips become free. Moving 3,000 bananas 1 km now costs 3 bananas (only the 3 forward trips eat). Stage 1: 1,000 ÷ 3 = 333⅓ km. Stage 2: 1,000 ÷ 2 = 500 km. Total so far 833⅓ km. Final stretch: 166⅔ km, leaving 833⅓ bananas.

2. **2,000 bananas instead of 3,000.** Stage 1 (2 loads, 3 per km): 333⅓ km to drop to 1,000. Final stretch 666⅔ km. You arrive with 333⅓ (333 whole).

3. **What's the furthest the camel can travel with 3,000 bananas (no need to have any left)?** Keep the same stages and run the last 1,000 bananas to zero: 200 + 333⅓ + 1,000 = 1,533⅓ km.

## Practise it

- Redo the main puzzle on paper without looking, writing the stage table.
- Do variant 2 from scratch and time yourself. Aim for under 5 minutes.
- Explain to someone in one sentence why the cost per km is 5, then 3, then 1.
