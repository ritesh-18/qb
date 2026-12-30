# 21 · Two trains and a bird flying between them

## The puzzle

Two trains are 200 km apart on the same straight track, heading toward each other. Each train travels at 50 km/h.

A bird starts at the front of the first train and flies toward the second train at 75 km/h. When it reaches the second train, it instantly turns around and flies back to the first. It keeps doing this, zig-zagging between the trains, until the trains meet (and the bird, sadly, is squashed between them).

How far does the bird fly in total?

## Hints

<details><summary>Hint 1</summary>

You could add up each leg of the bird's journey. That gives an infinite series. Is there a faster way?

</details>

<details><summary>Hint 2</summary>

The bird flies at a constant speed the whole time. If you knew how long it flew for, you'd know the distance.

</details>

<details><summary>Hint 3</summary>

How long until the trains meet?

</details>

## Solution

<details><summary>Show the solution</summary>

**Answer: 150 km.**

**The fast way.**

1. The trains close the gap at 50 + 50 = 100 km/h.
2. They start 200 km apart, so they meet after 200 ÷ 100 = **2 hours**.
3. The bird flies non-stop at 75 km/h for those 2 hours.
4. Distance = 75 × 2 = **150 km**.

That's the whole solution. The zig-zag doesn't matter.

**The slow way (to show the two agree).** Let's do the first leg.

- The bird and train 2 approach each other at 75 + 50 = 125 km/h. The gap is 200 km. They meet after 200 ÷ 125 = 1.6 hours. The bird has flown 75 × 1.6 = 120 km.
- In that time each train moved 50 × 1.6 = 80 km. The trains are now 200 − 160 = 40 km apart.

So each leg shrinks the gap by a factor of 40/200 = 1/5. The bird's leg distances are 120, then 120/5 = 24, then 4.8, and so on.

Total = 120 × (1 + 1/5 + 1/25 + ...) = 120 × 1 / (1 − 1/5) = 120 × 5/4 = **150 km**.

| Leg | Gap at start (km) | Bird flies (km) | Running total (km) |
| --- | --- | --- | --- |
| 1 | 200 | 120 | 120 |
| 2 | 40 | 24 | 144 |
| 3 | 8 | 4.8 | 148.8 |
| 4 | 1.6 | 0.96 | 149.76 |
| ... | → 0 | → 0 | → 150 |

Both methods agree. The fast way just avoids the series.

There's a well-known story that the mathematician John von Neumann was asked this, answered instantly, and when asked if he knew the trick said he had summed the series. Whether it's true or not, the point stands: the time-based method is what interviewers want.

</details>

## Why it's asked, and what they look for

This puzzle rewards changing the question. "How far does the bird fly?" sounds like a distance problem with infinitely many pieces. "How long does the bird fly?" is a one-line answer.

Interviewers want to see:

- Do you look for a simpler quantity before diving into detail?
- If you start the series, do you notice it's geometric and finish it cleanly?
- Can you check your answer two ways?

In engineering this is the habit of asking "what's the bottleneck?" or "what's the total time budget?" instead of tracing every request hop by hop.

## How to talk through it in the interview

1. **Restate the numbers** and make sure the trains' speeds are each 50 km/h, not combined.
2. **Name the shortcut.** "The bird's speed is constant, so distance is speed × time. I just need the time until the trains meet."
3. **Compute.** 200 ÷ 100 = 2 hours, 75 × 2 = 150 km.
4. **Offer the check.** "I can confirm it with the series: the first leg is 120 km and each leg is a fifth of the last, which sums to 150."

If you start with the series and get stuck, it's fine to stop and say "there's an easier way" and switch. That's a good signal, not a bad one.

## Variants

1. **Trains at different speeds: 40 km/h and 60 km/h, 200 km apart, bird at 75 km/h.** Closing speed is 100 km/h, so still 2 hours, still 150 km. The individual speeds don't matter, only their sum.

2. **How many times does the bird turn around?** Infinitely many, in theory. The legs get shorter and shorter, and there are infinitely many of them before the 2 hours are up. In reality, the bird would be squashed at some point.

3. **Two cyclists 30 km apart ride toward each other at 10 km/h each. A fly goes back and forth at 25 km/h. How far does the fly go?** They meet after 30 ÷ 20 = 1.5 hours. The fly covers 25 × 1.5 = 37.5 km.

## Practise it

- Solve the main puzzle in under 30 seconds, then do the series version in under 3 minutes.
- Change the numbers yourself (for example 300 km, 60 and 90 km/h, bird at 120 km/h) and solve. (Answer: 2 hours, 240 km.)
- Explain to someone why the zig-zag doesn't affect the answer.
