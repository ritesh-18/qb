# 28 · Three switches and one bulb in another room

## The puzzle

You're standing outside a closed room. Next to you are three switches, labelled A, B and C. All are off. Inside the room is one ordinary incandescent bulb (the old filament type), connected to exactly one of the switches.

You can flip the switches as much as you like. But you can open the door and go into the room **only once**. After you go in, you can't touch the switches again.

How do you work out which switch controls the bulb?

## Hints

<details><summary>Hint 1</summary>

With one visit, "on" or "off" only gives you two outcomes. You need three. What else can you observe about a bulb?

</details>

<details><summary>Hint 2</summary>

Think about what an incandescent bulb does when it's been on for a while, besides giving light.

</details>

<details><summary>Hint 3</summary>

Use time. A switch that was on for a while and then turned off leaves a trace.

</details>

## Solution

<details><summary>Show the solution</summary>

**Method.**

1. Turn switch **A** on. Leave it on for about 10 minutes.
2. Turn **A** off. Turn switch **B** on.
3. Leave **C** off the whole time.
4. Go into the room straight away.

**Read the bulb.**

| What you see and feel | Switch |
| --- | --- |
| Bulb is on | B |
| Bulb is off, but warm | A |
| Bulb is off and cold | C |

**Why it works.** You need to tell apart three possibilities with one visit. Light alone gives only two states (on or off). Heat gives a second, independent signal: an incandescent bulb gets hot when it's been on for a while and stays warm for a few minutes after it's turned off. Combining light and heat gives three distinguishable outcomes, one per switch.

Think of it as information: one visit, two binary signals (light: yes/no, warm: yes/no). That's up to 4 combinations, enough for 3 switches. The "on and cold" combination doesn't happen in practice if you go in quickly after switching B on, since a bulb that just came on hasn't heated much. Even if it has, "on" alone already tells you it's B.

</details>

## Why it's asked, and what they look for

This puzzle tests lateral thinking: finding a second source of information when the obvious one isn't enough. Interviewers want to see:

- Do you recognise that you need three outcomes and "on/off" gives only two? Counting outcomes is the key step.
- Do you look beyond the obvious property?
- Do you check the assumptions? For example, does the solution still work with an LED bulb? (LEDs run much cooler, so the heat trick is unreliable. Raising this yourself is a strong signal.)

In engineering, this is like debugging with limited access. You can't attach a debugger in production, so you look for side signals: log timestamps, metrics, memory usage, file modification times. A "warm bulb" is a side-channel.

## How to talk through it in the interview

1. **Clarify.** "One bulb, connected to exactly one switch. One visit to the room. Is it an incandescent bulb?"
2. **Count outcomes.** "Three switches, so I need three distinguishable states. On and off only gives two."
3. **Look for another signal.** "A bulb that has been on gets hot. That's a second property."
4. **Give the plan** and the reading table.
5. **Mention limits.** "With an LED bulb, heat may not be noticeable. Then I'd want another trick, or another visit."

## Variants

1. **Four switches, one bulb, one visit.** Use two signals: light and heat. Switch A on for 10 minutes then off (off and warm). Switch B on just before going in (on, cold or barely warm). Switch C on for 10 minutes and left on (on and hot). Switch D never on (off and cold). Four combinations, four switches. This relies on being able to tell "just switched on" from "on for 10 minutes" by touch, which works for incandescent bulbs.

2. **Three switches, three bulbs in the room, each switch controls one bulb. One visit.** Same trick: A on for 10 minutes then off, B on. The lit bulb is B's, the warm dark bulb is A's, the cold dark bulb is C's.

3. **The bulb is an LED, and you're allowed two visits.** Visit 1: turn A on, go in. If lit, it's A. If not, come out, turn A off and B on, go in again. If lit, it's B; otherwise C. Two visits handle three switches with only on/off information.

## Practise it

- Explain the solution and the "count the outcomes" reasoning in under 60 seconds.
- Work through variant 1 and draw the 2 × 2 table of light and heat.
- Think of one real debugging story where you used a side signal (a timestamp, a metric) instead of direct access, and practise mentioning it in one sentence.
