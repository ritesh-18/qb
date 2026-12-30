# 25 · Blue-eyed islanders (common knowledge)

## The puzzle

On an island live 100 people with blue eyes and some people with brown eyes. Everyone on the island is a perfect logician, and everyone knows everyone else is a perfect logician.

The rules of the island:

- Nobody knows their own eye colour. There are no mirrors, and nobody talks about eye colour.
- Everyone can see everyone else's eyes.
- If someone works out that they have blue eyes, they must leave the island at midnight that same night.

One day a visitor, whom everyone trusts, stands up in front of everyone and says: **"At least one of you has blue eyes."**

What happens, and when?

The puzzling part: everyone could already see blue-eyed people before the visitor spoke. So what new information did the visitor give?

## Hints

<details><summary>Hint 1</summary>

Start with a tiny case: only 1 blue-eyed person on the island. What happens after the announcement?

</details>

<details><summary>Hint 2</summary>

Now try 2 blue-eyed people, A and B. A sees B's blue eyes. What does A expect B to do on the first night, if A's own eyes are brown?

</details>

<details><summary>Hint 3</summary>

Build up by induction: if k blue-eyed people leave on night k, what happens with k + 1?

</details>

## Solution

<details><summary>Show the solution</summary>

**Answer: on the 100th night after the announcement, all 100 blue-eyed people leave together.** Nobody leaves before then. The brown-eyed people never leave.

**Case n = 1.** The single blue-eyed person looks around and sees no blue eyes. The visitor says at least one person has blue eyes. So it must be them. They leave on night 1.

**Case n = 2.** Blue-eyed A and B. A sees one blue-eyed person (B). A thinks: "If my eyes are brown, B sees no blue eyes, and by the n = 1 logic, B leaves on night 1." Night 1 passes, and B doesn't leave. So A concludes: "B must have seen someone with blue eyes, and the only candidate is me." B reasons the same way about A. Both leave on night 2.

**Case n = 3.** Each blue-eyed person sees 2 others. Each thinks: "If I'm brown, those 2 will leave on night 2." When they don't leave on night 2, each concludes they themselves are blue. All 3 leave on night 3.

**General rule (by induction).** If there are n blue-eyed people, each one sees n − 1. They know that if they were brown, the n − 1 would leave on night n − 1. When that doesn't happen, they know they are blue. All n leave on night n.

| Blue-eyed people | Each sees | Expects them to leave on night | Leaves on night |
| --- | --- | --- | --- |
| 1 | 0 | n/a | 1 |
| 2 | 1 | 1 | 2 |
| 3 | 2 | 2 | 3 |
| 100 | 99 | 99 | 100 |

**What did the visitor add?** Everyone already knew "at least one person has blue eyes". But they didn't know that **everyone knew that everyone knew that ...** it, 100 levels deep. This is called **common knowledge**: a fact everyone knows, everyone knows everyone knows, and so on forever.

With 2 blue-eyed people, A knows someone has blue eyes (A sees B). But A doesn't know that B knows it, since if A is brown, B sees no blue eyes. The public announcement fixes this. It also starts a shared clock: "night 1" is the same night for everybody. The induction needs that shared starting point.

</details>

## Why it's asked, and what they look for

This is a harder puzzle, asked to see how you handle nested reasoning and induction. It's popular in quant and research-style interviews and sometimes at product companies for senior roles.

What they look for:

- Starting with n = 1 and n = 2 instead of trying to reason about 100 people at once.
- Spotting the pattern and stating it as induction.
- Being able to explain the "what new information?" question. That's what separates someone who has memorised the answer from someone who understands it.

There's a direct link to distributed systems. In consensus protocols and the "two generals" problem, it's not enough for each node to know a fact. Nodes need to know that the others know it, and so on. A broadcast that everyone sees at the same time creates common knowledge, which is why "everyone received this message in round r" is such a powerful guarantee.

## How to talk through it in the interview

1. **Clarify the rules.** "Perfect logicians, no communication, leave at midnight on the day they deduce. Announcement made to everyone at once."
2. **Start tiny.** Do n = 1 aloud, then n = 2 carefully.
3. **Spot the pattern.** "With n blue-eyed people, they leave on night n."
4. **State it as induction** in one or two sentences.
5. **Answer the deep question.** "The visitor didn't tell anyone a new fact, but made it common knowledge and set a shared day 1."

Take your time with n = 2. If you get that one crisp, the rest follows.

## Variants

1. **What if the visitor says "at least one of you has blue eyes" to each person privately, one at a time?** Then it isn't common knowledge. Nobody knows that the others were told the same thing at the same time, so the induction never starts. Nobody leaves.

2. **What do brown-eyed people do?** They never leave. After the blue-eyed people leave on night 100, each brown-eyed person knows they're not blue, but they don't know what colour they are (could be brown or something else), unless the puzzle says only blue and brown exist. If it does, they can deduce they're brown, but the rule only forces blue-eyed people to leave.

3. **The muddy children puzzle.** Several children play outside; some get mud on their foreheads. A parent says "at least one of you is muddy. If you know you are muddy, step forward." They ask this repeatedly. With k muddy children, all of them step forward on the k-th asking. Same structure, often easier to explain.

## Practise it

- Explain n = 2 to a friend until they agree with every step.
- Then explain n = 3 without writing anything down.
- Practise a two-sentence answer to "what new information did the visitor give?"
