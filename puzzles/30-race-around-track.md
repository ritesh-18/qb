# 30 · Running track: lapping and meeting point problems

## The puzzle

Two runners, Asha and Bilal, start together at the same point on a 400-metre circular track. Asha runs at a steady 5 m/s and Bilal at a steady 3 m/s.

**Part A.** If they run in the **same direction**, after how many seconds does Asha first catch up with (lap) Bilal? Where on the track does it happen?

**Part B.** If they run in **opposite directions**, after how many seconds do they first meet?

**Part C.** In each case, at how many **distinct points** on the track do they ever meet?

**Part D.** After how many seconds are both of them back at the starting point at the same time?

## Hints

<details><summary>Hint 1</summary>

Use relative speed. In the same direction, Asha gains on Bilal at 5 − 3 = 2 m/s. In opposite directions, they close the gap at 5 + 3 = 8 m/s.

</details>

<details><summary>Hint 2</summary>

For a meeting in the same direction, Asha needs to gain a full lap (400 m) on Bilal. For opposite directions, together they need to cover 400 m.

</details>

<details><summary>Hint 3</summary>

For Part D, work out each runner's lap time. You need a time that is a whole number of laps for both.

</details>

## Solution

<details><summary>Show the solution</summary>

### Part A: same direction, 200 seconds, at the 200 m mark

Asha gains 2 metres on Bilal every second. To lap Bilal, Asha needs to gain 400 m.

Time = 400 ÷ 2 = **200 seconds**.

Where? Asha has run 5 × 200 = 1,000 m, which is 2 full laps (800 m) plus 200 m. So they meet at the **200 m mark** (halfway round). Check: Bilal has run 3 × 200 = 600 m = 1 lap + 200 m. Same spot.

### Part B: opposite directions, 50 seconds

They approach each other at 5 + 3 = 8 m/s. Together they must cover one lap.

Time = 400 ÷ 8 = **50 seconds**.

Asha has run 250 m one way; Bilal has run 150 m the other way. 250 + 150 = 400. They meet 250 m along Asha's direction.

### Part C: distinct meeting points

There's a neat rule. Write the speed ratio in lowest terms: 5 : 3.

- **Same direction:** they meet at |5 − 3| = **2 distinct points**.
- **Opposite directions:** they meet at 5 + 3 = **8 distinct points**.

Why? In the same direction they meet every 200 s, each time 1,000 m further along for Asha, which is 200 m further round the track. So the meeting points are 200 m, 0 m, 200 m, 0 m, ... Only two.

In opposite directions they meet every 50 s, each time 250 m further for Asha. The points are 250, 100 (since 500 − 400), 350, 200, 50, 300, 150, 0, then it repeats. Eight points, evenly spaced 50 m apart.

| Meeting | Same direction (time, Asha's position) | Opposite directions (time, Asha's position) |
| --- | --- | --- |
| 1 | 200 s, 200 m | 50 s, 250 m |
| 2 | 400 s, 0 m | 100 s, 100 m |
| 3 | 600 s, 200 m | 150 s, 350 m |
| 4 | 800 s, 0 m | 200 s, 200 m |
| 5 | | 250 s, 50 m |
| 6 | | 300 s, 300 m |
| 7 | | 350 s, 150 m |
| 8 | | 400 s, 0 m (back at start) |

### Part D: both at the start together after 400 seconds

Lap times: Asha takes 400 ÷ 5 = 80 s. Bilal takes 400 ÷ 3 = 133⅓ s.

We need a time t that is a whole number of laps for both. Asha is at the start when t is a multiple of 80. Bilal is at the start when t is a multiple of 400/3, which means 3t must be a multiple of 400.

Try multiples of 80: 80, 160, 240, 320, **400**. At 400 s, Bilal has run 1,200 m = exactly 3 laps. So both are at the start after **400 seconds** (Asha has done 5 laps, Bilal 3).

A shortcut: when speeds are in ratio a : b (lowest terms), they're both back at the start after the faster runner completes a laps. Here a = 5 laps of 80 s = 400 s.

I checked all of this with a script that lists meeting times and positions using exact fractions: 2 distinct points in the same direction, 8 in opposite directions, and both at the start first at 400 s.

</details>

## Why it's asked, and what they look for

Track problems are common in aptitude rounds at Indian service and product companies, and in campus placement tests. They test:

- **Relative speed,** the single most useful idea in motion problems.
- **Modular thinking:** positions on a circle wrap around, just like `index % n` in a circular buffer or round-robin scheduler.
- **LCM reasoning** for "when do they sync up?", which is the same maths as "when do two cron jobs with different periods both fire at once?"

Interviewers look for clean setup (write down speeds and the track length), use of relative speed instead of tracking each runner separately, and checking the answer by computing both runners' positions.

## How to talk through it in the interview

1. **Write down the givens.** Track 400 m, speeds 5 and 3 m/s, same start.
2. **Use relative speed.** "Same direction, Asha gains 2 m/s and needs a full lap, so 200 s."
3. **Find the position** by computing Asha's distance mod 400, then check with Bilal's.
4. **Opposite directions.** "Closing at 8 m/s, so 50 s."
5. **Distinct points.** Explain the step size round the track, or state the ratio rule and check it with a table.
6. **Sync time.** Lap times, then the smallest common multiple.

## Variants

1. **Speeds 6 m/s and 4 m/s on the same 400 m track.** Ratio 3 : 2. Same direction: 1 meeting point (they always meet at the start, every 200 s). Opposite directions: 5 meeting points, 80 m apart (meeting every 40 s).

2. **Bilal starts 100 m ahead of Asha, same direction.** Asha needs to gain 100 m at 2 m/s: **50 seconds**. Asha has run 250 m, and Bilal has run 150 m from the 100 m start, so both are at 250 m.

3. **Three runners at 2, 3 and 5 m/s, same direction, same start, 400 m track. When are all three first together again?** Pairwise gaps close at 1, 2 and 3 m/s. The slowest pair (2 and 3 m/s) meets only every 400 s. At 400 s the runners have done 2, 3 and 5 full laps, so all three are at the start. Answer: **400 seconds**.

## Practise it

- Solve Parts A and B without notes in under 2 minutes.
- Draw the 8 opposite-direction meeting points on a circle and check they're evenly spaced.
- Redo the whole puzzle with speeds 7 and 3 m/s on a 500 m track. (Same direction: 125 s, 4 points. Opposite: 50 s, 10 points. Both at start: 500 s.)
