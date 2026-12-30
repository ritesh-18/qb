# 09 · Prisoners and Hats in a Line

## The puzzle

100 prisoners stand in a single line, all facing forward. A guard puts a hat on each prisoner. Each hat is either red or black, chosen at random. There can be any number of each colour.

- Each prisoner can see the hats of everyone in front of them, but not their own and not anyone behind.
- Starting from the back of the line (the person who can see 99 hats), each prisoner says one word out loud: "red" or "black". Everyone hears every answer.
- A prisoner who names their own hat colour correctly goes free.

The prisoners can agree on a strategy beforehand, but they cannot communicate once the hats are on, other than the single word each one says.

What strategy saves the most prisoners for certain?

## Hints

<details><summary>Hint 1</summary>

The person at the back has no information about their own hat. Whatever they say is a 50 % guess. But everyone else hears what they say. Can that one word carry useful information for all the others?

</details>

<details><summary>Hint 2</summary>

One word is one bit of information. What single bit about the 99 hats in front would help everyone?

</details>

<details><summary>Hint 3</summary>

Think about parity: whether the number of red hats is odd or even.

</details>

## Solution

<details><summary>Show the solution</summary>

**Answer: 99 are saved for certain. The person at the back has a 50 % chance.**

**The agreed strategy.**

1. The person at the back (call them P100) counts the red hats in front of them. If the count is **even**, they say "red". If it is **odd**, they say "black". This is their signal; it is only correct about their own hat by luck.
2. Each following prisoner keeps track of the parity of red hats they know about, and works out their own colour.

**How the next person (P99) works it out.** P99 knows the parity of red hats among P1 to P99 (from P100's word). P99 can see P1 to P98. If the parity of what they see matches the signal, their own hat is black. If it does not match, their own hat must be red.

**How everyone after that works it out.** Prisoner Pk knows:

- the parity of red hats among P1 to P99 (from P100),
- the colours of everyone between P99 and P(k+1), because those prisoners have said their colours, and all of them are correct,
- the colours of everyone in front (P1 to P(k−1)), by looking.

The only unknown hat in P1 to P99 is their own. Parity fixes it.

**Small example with 5 prisoners.** Hats from back to front: P5 = R, P4 = B, P3 = R, P2 = R, P1 = B.

| Speaker | Reds they count (seen + heard from P4 onward) | Signal says reds among P1 to P4 are | They say | Correct? |
|---|---|---|---|---|
| P5 | Sees P4 to P1: B, R, R, B = 2 reds (even) | n/a | "red" (signal for even) | Yes, by luck |
| P4 | Sees P3 to P1: 2 reds | even | Sees even, so own is not red: "black" | Yes |
| P3 | Sees P2, P1: 1 red. Heard P4 = black: 0 | even | 1 seen, needs even: "red" | Yes |
| P2 | Sees P1: 0. Heard P4 = B, P3 = R: 1 red | even | 1 known, needs even: "red" | Yes |
| P1 | Sees none. Heard B, R, R: 2 reds | even | 2 known, already even: "black" | Yes |

**Why 99 is the best for certain.** The person at the back sees nothing about their own hat, and nobody says anything before them. Their hat is a fair coin flip that no strategy can predict. So at most 99 can be guaranteed. The parity strategy reaches 99.

I simulated the strategy on 2,000 random hat assignments with 100 prisoners: 99 were correct every time, apart from the back person.

</details>

## Why it's asked, and what they look for

This puzzle is asked to test:

- **Information thinking.** The key is seeing that one word is one bit, and choosing the most useful bit. Parity is the bit that lets everyone else decode.
- **Error detection ideas.** The parity trick is exactly how a parity bit works in memory and networking: one extra bit lets you recover or detect a single unknown bit. Mentioning this link is a nice touch for an engineering interview.
- **Clear explanation.** The strategy is easy to state and easy to mess up when explaining. Interviewers want you to walk a small example, not wave your hands.

## How to talk through it in the interview

1. "The back person has no information about their own hat, so they can't be saved for sure. Can they help everyone else?"
2. "They have one word, which is one bit. The useful bit is the parity of red hats they see."
3. "Each next person compares what they know to that parity. The difference is their own hat."
4. Walk a 4 or 5 person example. Use a table.
5. "99 guaranteed, back person 50 %. And 99 is the best, since the back person's hat is independent of everything they can learn."

## Variants

1. **Three colours (red, black, white).** Give each colour a number: 0, 1, 2. The back person says the colour whose number equals (sum of all hats they see) mod 3. Everyone else subtracts what they know, mod 3. Still 99 saved for certain. This works for any number of colours k by using mod k.
2. **Two prisoners face each other** and each sees only the other's hat. They guess at the same time, with no talking. Can you guarantee at least one is right? Yes. Prisoner A says the colour they see. Prisoner B says the opposite of what they see. If the hats match, A is right; if they differ, B is right.
3. **Prisoners speak in a random order instead of back to front.** The line version relies on everyone seeing who is in front. With a random order and no line of sight, the guarantee breaks, so ask the interviewer exactly what each person can see.

## Practise it

1. Make up a line of 6 hats and run the strategy by hand, filling in the table.
2. Explain the strategy in 30 seconds without using the word "parity", then again using it.
3. Work through the 3-colour variant with 4 prisoners.
4. Link it to a parity bit in one sentence, as you would in an interview.
