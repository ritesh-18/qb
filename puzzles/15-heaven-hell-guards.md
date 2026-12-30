# 15 · Two Doors, Two Guards: One Lies, One Tells the Truth

## The puzzle

You stand in front of two doors. One leads to heaven, the other to hell. You do not know which is which.

Each door has a guard. One guard always tells the truth. The other always lies. You do not know which guard is which. Both guards know which door is which, and both know which of them is the liar.

You may ask **one question** to **one guard**. How do you find the door to heaven?

## Hints

<details><summary>Hint 1</summary>

A direct question ("Which door is heaven?") is useless, because you do not know whether the answer is true or a lie.

</details>

<details><summary>Hint 2</summary>

You want a question where the truth-teller and the liar give the **same** answer. One way: make the answer pass through both guards, so the lie is applied exactly once whichever guard you ask.

</details>

<details><summary>Hint 3</summary>

Ask a guard what the **other** guard would say.

</details>

## Solution

<details><summary>Show the solution</summary>

**Ask either guard: "If I asked the other guard which door leads to heaven, which door would they point to?" Then go through the other door.**

Suppose the left door is heaven. Check both cases.

| You ask | What the other guard would say | What the guard you ask tells you | Points to |
|---|---|---|---|
| Truth-teller | The other is the liar, who would say "right" | Reports it honestly: "right" | Hell |
| Liar | The other is the truth-teller, who would say "left" | Lies about it: "right" | Hell |

Both guards point to the hell door. So you take the opposite door.

**Why it works.** Every path through the question involves exactly one lie. If you ask the truth-teller, the lie comes from the liar they are describing. If you ask the liar, the truth-teller's answer passes through the liar's lie. One lie flips the answer once, so the answer is always wrong, and always wrong in a predictable way.

**A second solution: ask a guard about themselves.** "If I asked you which door leads to heaven, which door would you point to?"

| You ask | Direct answer they would give | What they tell you | Points to |
|---|---|---|---|
| Truth-teller | "left" | "left" (honest) | Heaven |
| Liar | "right" (a lie) | Lies about what they would say: "left" | Heaven |

Here the liar lies twice, and two lies cancel. Both guards point to heaven. Go through the door they point to.

Both questions work. The first uses one lie (always wrong). The second uses zero or two lies (always right).

**Yes or no version.** If the guards may only answer yes or no, ask either guard: "Would the other guard say that the left door leads to heaven?" If the left door is heaven, the truth-teller honestly reports the liar's "no", and the liar falsely reports the truth-teller's "yes" as "no". So "no" means the left door is heaven, and "yes" means it is hell.

</details>

## Why it's asked, and what they look for

This is a short logic puzzle, often used in campus interviews and as a warm-up. It tests:

- **Designing a test that works whatever the hidden state.** You do not know which guard is which, so you need a question that gives the same answer in both cases. Engineers do this when writing a health check or test that must give a clear signal without knowing the internal state.
- **Thinking in compositions.** A lie is like a NOT gate. Two NOTs cancel; one NOT flips. Seeing it as logic (true/false, NOT) shows structured thinking. This is the same reasoning used in boolean logic and bit tricks.
- **Checking all cases.** A strong candidate does not stop at "it works"; they write a 2-row table showing both guards.

## How to talk through it in the interview

1. "A direct question doesn't help, because I don't know who's lying."
2. "I want a question that gives the same answer from both guards. If I route the answer through both guards, the lie is applied exactly once."
3. State the question about the other guard.
4. Walk both cases with a small table.
5. Mention the self-referential version and the NOT-gate view: "One lie flips, two lies cancel."

## Variants

1. **One guard only, who might be a liar or a truth-teller.** Ask: "If I asked you whether the left door leads to heaven, would you say yes?" The truth-teller answers honestly. The liar would say the wrong thing to the inner question, then lies about that, which flips it back. So "yes" means the left door is heaven, from either kind of guard.
2. **The guards may only answer yes or no.** Ask either guard: "Would the other guard say the left door leads to heaven?" A "no" means left is heaven; a "yes" means left is hell. (See the solution for the check.)
3. **Three guards: one truthful, one liar, one who answers randomly, and you get three yes or no questions.** This is a much harder version, known as "the hardest logic puzzle ever". The key first step is to use a question to find a guard who is certainly not the random one, then ask that guard the remaining questions using the self-referential trick. You will rarely be asked to solve it fully, but knowing the first step shows depth.

## Practise it

1. Draw both tables (other-guard question and self question) from memory.
2. Explain "one lie flips, two lies cancel" in one sentence.
3. Check variant 1 with a table for both kinds of guard and both door positions (four rows).
4. Write the logic as a TypeScript function: `answer(isLiar, leftIsHeaven)` for each question, and confirm by looping over all four combinations.
