# 20 · Angle between clock hands at 3:15

## The puzzle

On an ordinary analogue clock, what is the angle between the hour hand and the minute hand at 3:15?

Most people say 0 degrees. That's wrong. Find the right answer, then find a formula that works for any time.

## Hints

<details><summary>Hint 1</summary>

At 3:15 the minute hand points exactly at the 3. Does the hour hand also point exactly at the 3?

</details>

<details><summary>Hint 2</summary>

The hour hand moves slowly but continuously. In one hour it moves from one number to the next, which is 30 degrees. How far does it move in 15 minutes?

</details>

<details><summary>Hint 3</summary>

Work out how many degrees each hand moves per minute. Then the angle is the difference between their positions.

</details>

## Solution

<details><summary>Show the solution</summary>

**Answer: 7.5 degrees.**

**Step 1. Speeds of the hands.**

- The minute hand goes all the way round, 360 degrees, in 60 minutes. That's **6 degrees per minute**.
- The hour hand goes all the way round in 12 hours, which is 720 minutes. That's 360 ÷ 720 = **0.5 degrees per minute**. Equivalently, 30 degrees per hour.

**Step 2. Positions at 3:15,** measured clockwise from 12.

- Minute hand: 15 minutes × 6 = **90 degrees**. (It points at the 3.)
- Hour hand: at 3:00 it is at 3 × 30 = 90 degrees. In the next 15 minutes it moves 15 × 0.5 = 7.5 degrees more. So it is at **97.5 degrees**, a quarter of the way from the 3 toward the 4.

**Step 3. Difference.** 97.5 − 90 = **7.5 degrees**.

```
          12
     11        1
  10              2
 9                 3 ← minute hand (90°)
                   \  ← hour hand (97.5°), a bit past 3
  8               4
     7         5
          6
```

**The general formula.** At `h` hours and `m` minutes (h from 0 to 11):

- Hour hand: 30h + 0.5m degrees.
- Minute hand: 6m degrees.
- Difference: |30h + 0.5m − 6m| = **|30h − 5.5m|**.

If the result is more than 180, subtract it from 360 to get the smaller angle.

**Checks with the formula.** I ran these through a script to be sure.

| Time | 30h − 5.5m | Smaller angle |
| --- | --- | --- |
| 3:15 | 90 − 82.5 = 7.5 | 7.5° |
| 9:45 | 270 − 247.5 = 22.5 | 22.5° |
| 12:30 | 0 − 165 = −165 | 165° |
| 4:20 | 120 − 110 = 10 | 10° |
| 2:20 | 60 − 110 = −50 | 50° |

(For 12 o'clock, use h = 0.)

</details>

## Why it's asked, and what they look for

This is a "do you rush?" question. The trap answer, 0 degrees, comes from forgetting that the hour hand moves continuously. The interviewer learns:

- Whether you stop and check your first instinct.
- Whether you can turn a picture into rates and positions.
- Whether you can produce a general formula and test it.

It's also a favourite as a coding warm-up: "write a function that returns the angle between the hands". That tests edge cases like 12:00, taking the smaller angle, and floating-point output.

## How to talk through it in the interview

1. **Say the trap out loud.** "My first instinct is zero, but the hour hand moves during those 15 minutes, so it's past the 3."
2. **Get the rates.** "Minute hand: 6 degrees a minute. Hour hand: half a degree a minute."
3. **Compute both positions** from 12 o'clock, then subtract.
4. **Give the formula** |30h − 5.5m| and mention the "take 360 minus it if over 180" step.
5. **Test it** on an easy time you know, like 6:00 (180°) or 9:00 (90°).

If asked to code it, mention: convert 12 to 0, use floating point, return `min(a, 360 − a)`.

## Variants

1. **How many times a day do the hands overlap?** 22 times in 24 hours, not 24. The minute hand gains 5.5 degrees per minute on the hour hand, so it laps it every 360 ÷ 5.5 = 65 5/11 minutes. In 12 hours that's 720 ÷ 65 5/11 = 11 overlaps. So 22 in a day. The overlaps are at 12:00, about 1:05:27, 2:10:55, and so on; there's no overlap between 11:00 and 12:00 other than 12:00 itself.

2. **When exactly after 3:00 do the hands first overlap?** Set 90 + 0.5m = 6m, so 5.5m = 90, m = 16 4/11 minutes. That's about 3:16:22.

3. **How many times a day are the hands at a right angle?** 44 times. In each 12-hour period the minute hand gains a full lap on the hour hand 11 times, and in each lap the angle passes through 90° twice. 11 × 2 × 2 = 44.

## Practise it

- Without notes, compute the angle at 7:20, 11:50 and 1:30. (Answers: 100°, 55°, 135°.)
- Write a function `clockAngle(h, m)` in TypeScript and test it on the table above.
- Explain variant 1 in under 2 minutes.
