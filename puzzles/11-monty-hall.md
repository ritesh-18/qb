# 11 · The Monty Hall Problem

## The puzzle

You are on a game show. There are 3 closed doors. Behind one is a car; behind the other two are goats. You want the car.

1. You pick a door, say door 1. It stays closed.
2. The host, who knows where the car is, opens one of the other two doors and shows a goat. The host always does this: always opens a door, never your door, never the car. If both other doors have goats, the host picks one at random.
3. The host offers you a choice: stay with door 1, or switch to the other closed door.

Should you switch? What is your chance of winning the car if you stay, and if you switch?

## Hints

<details><summary>Hint 1</summary>

Before the host does anything, what is the chance your first pick is the car? Does the host's action change where the car actually is?

</details>

<details><summary>Hint 2</summary>

The host never opens the car door. Think about what happens in each of the 3 equally likely starting situations: car behind door 1, door 2 or door 3.

</details>

<details><summary>Hint 3</summary>

Imagine 100 doors. You pick one, and the host opens 98 goat doors, leaving yours and one other. Would you switch now?

</details>

## Solution

<details><summary>Show the solution</summary>

**Answer: switch. Staying wins 1/3 of the time. Switching wins 2/3 of the time.**

**List the cases.** You pick door 1. The car is equally likely to be behind any door.

| Car is behind | Probability | Host opens | Stay (door 1) | Switch |
|---|---|---|---|---|
| Door 1 | 1/3 | Door 2 or 3 (random) | Win | Lose |
| Door 2 | 1/3 | Door 3 (forced) | Lose | Win |
| Door 3 | 1/3 | Door 2 (forced) | Lose | Win |
| | | **Total** | **1/3** | **2/3** |

**Why intuition says 50-50, and why it is wrong.** After one door is opened, two doors are left, so it feels like each has a half chance. But the two doors are not symmetric. Your door was chosen by you, at random, before anything happened. The other door survived a filter: the host had to avoid the car when choosing what to open. Whenever your first pick was wrong (2/3 of the time), the host is forced to leave the car behind the other door.

A simpler way to see it: switching wins exactly when your first pick was wrong. Your first pick is wrong with probability 2/3.

**Using Bayes' rule.** Say you pick door 1 and the host opens door 3.

- P(host opens 3 | car at 1) = 1/2 (host chooses randomly between 2 and 3)
- P(host opens 3 | car at 2) = 1 (host is forced)
- P(host opens 3 | car at 3) = 0 (host never shows the car)

Each car position has prior 1/3. So

P(car at 2 | host opens 3) = (1/3 × 1) / (1/3 × 1/2 + 1/3 × 1 + 0) = (1/3) / (1/2) = 2/3.

**Simulation check.** I simulated 200,000 games with a script. Switching won about 66.6 % of the time.

</details>

## Why it's asked, and what they look for

This puzzle is asked at fintech companies, trading firms, data-science roles and often in AI engineer interviews, because it tests probability intuition. Interviewers look for:

- **Enumerating cases instead of trusting intuition.** The table above is the strongest move. It turns an argument into counting.
- **Understanding conditioning.** The host's knowledge matters. The "ignorant host" variant below gets a different answer, and that difference is the real test.
- **Explaining to a sceptic.** If the interviewer pushes back with "but there are two doors, so it's 50-50", can you explain calmly with the 100-door version?

For AI engineers, the same skill shows up in evaluation: how you select what you look at changes the probabilities. Picking only "interesting" failures for review, then measuring a rate from them, is the same trap.

## How to talk through it in the interview

1. Clarify the rules: "Does the host always open a door? Always a goat? Always offer the switch?" The answer depends on these.
2. "My first pick is right 1/3 of the time. The host's action doesn't move the car."
3. Draw the 3-row table.
4. "Switching wins exactly when my first pick was wrong, which is 2/3."
5. If they push back, use 100 doors.
6. Offer the variant: "If the host didn't know where the car was and happened to show a goat, it would be 1/2."

## Variants

1. **100 doors.** You pick one; the host, who knows, opens 98 goat doors. Switching wins 99/100, because it wins whenever your first pick was wrong.
2. **Ignorant host ("Monty Fall").** The host does not know where the car is, opens one of the other two doors at random, and it happens to show a goat. Now staying and switching each win 1/2. The reason: in the cases where the car was behind the other doors, half the time the host would have revealed the car, and those games are thrown out. My simulation of this case gave about 50 %.
3. **Host who only offers a switch when you picked the car** (a hostile host). If the host only ever offers a switch when you are right, switching always loses. This is why clarifying the host's rules matters.

## Practise it

1. Draw the 3-row table from memory.
2. Explain the answer to a friend who believes it is 50-50. Use the 100-door version if needed.
3. Work through the Bayes calculation for the ignorant-host variant on paper.
4. Write a 15-line TypeScript simulation of both the standard and ignorant-host versions and check you get about 0.667 and 0.5.
