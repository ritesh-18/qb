# 00 · How to Solve Puzzles in Interviews

This is the guide to the puzzle round. Read it before you start on puzzles 01 onwards. Every puzzle file in this folder uses the same layout: the puzzle, hidden hints, a hidden solution, why it is asked, how to talk through it, variants, and a practice plan.

## The puzzle round

Puzzle rounds still show up in Indian hiring, especially at service companies, some product companies' campus and lateral drives (Flipkart, Amazon, Microsoft IDC, Goldman Sachs, Oracle, many fintech and trading firms), and in "problem-solving" screens. For SDE-2 and AI engineer roles they are usually not a full round. They appear as one or two questions inside a DSA or managerial round, often as a warm-up or a tie-breaker.

The interviewer rarely cares whether you have seen the puzzle before. If you have, they can usually tell, and they will push you to a variant. What they want to see is:

| What they look at | What it means in practice |
|---|---|
| Structured thinking | You restate the problem, list constraints, and try small cases before guessing |
| Communication | You think out loud so they can follow and nudge you |
| Rigour | You check your answer, and can explain why it is the best, not only that it works |
| Coachability | When they give a hint, you use it instead of defending your first idea |
| Calm under ambiguity | You ask what is allowed instead of freezing or making silent assumptions |

A clean, honest "I know this one; let me explain it properly and then try a variant" scores better than pretending to work it out from scratch.

## A five-step method

Use the same steps every time. After a few puzzles it becomes automatic.

1. **Restate the puzzle in your own words.** "So I have 25 horses, 5 can race at once, I get only finishing order and no times, and I need the top 3 with the fewest races. Correct?" This catches misreadings early.
2. **List the rules and ask about the grey areas.** Can a rope be cut? Does the host always open a door? Are the pirates allowed to make deals? Write the answers down.
3. **Try the smallest cases.** 1 locker, 2 lockers, 3 lockers. 2 pirates, then 3. Small cases show the pattern and are easy to check.
4. **Name a technique** (see the list below) and apply it. Saying "let me work backwards from the end" tells the interviewer you have a plan.
5. **Verify and argue it is the best.** Walk one or two examples through your answer. Then say why you cannot do better (a lower bound, a counting argument, or "every other option is worse because...").

## The common techniques

Most interview puzzles fall to one of these. Each puzzle file tells you which one it uses.

### Small cases first
Shrink the problem until it is trivial, solve that, then grow it. The 100 lockers puzzle is hard at 100 and obvious at 10 once you write out which lockers stay open.

### Working backwards
Start from the end state and ask "what must have happened just before?" The pirates puzzle (14) is only solvable this way: solve for 1 pirate, then 2, then 3. Burning ropes (03) is also easier if you ask "what do I need at minute 30?"

### Invariants
An invariant is something that never changes no matter what moves you make. If the start and the goal have different values of the invariant, the goal is impossible. The water jugs puzzle (05) has one: every amount you can measure is a multiple of the greatest common divisor (gcd) of the jug sizes.

### Information counting
Every weighing on a balance gives one of 3 outcomes. Every yes/no test gives 1 of 2. If there are more possible answers than outcomes you can produce, no strategy can work. This gives you a lower bound for free.

| Puzzle | Possible answers | Outcomes per test | Tests needed |
|---|---|---|---|
| 8 balls, one heavy (07) | 8 | 3 | 2, since 3² = 9 ≥ 8 |
| 12 balls, heavy or light (06) | 24 | 3 | 3, since 3³ = 27 ≥ 24 |
| 1000 bottles, one poisoned (08) | 1000 | 2 per tester | 10, since 2¹⁰ = 1024 ≥ 1000 |

### Pigeonhole principle
If you put more than n items into n boxes, some box gets at least two. Example: in any group of 367 people, two must share a birthday (366 possible days including 29 February). The birthday paradox (12) is the probability version.

### Symmetry and pairing
Pair things up so they cancel. Gauss's trick for 1 + 2 + ... + 100 pairs 1 with 100, 2 with 99, and so on: 50 pairs of 101 = 5050. The lockers puzzle uses divisor pairs.

### Parity (odd and even)
Many puzzles hinge on whether something is odd or even. The hats puzzle (09) passes one bit of parity to save 99 people.

### Encoding
Treat each item as a number and each test as a digit. The poisoned wine puzzle (08) is binary encoding. Its two-round variant is base 3.

### Balancing the worst case
When you choose a split, make every outcome leave roughly the same amount of work. This is the idea behind the egg drop (02) and the 3-3-2 split in the 8 balls puzzle (07).

### Conditional probability
For probability puzzles, list every equally likely case and count. If that is too many, use a table, then Bayes' rule. Monty Hall (11) is the classic trap.

## Thinking out loud: what it sounds like

Bad: silence for three minutes, then "Is it 7?"

Good:

> "Let me restate it first... OK. My first thought is 6 races: 5 heats and a race of winners. But that only gives me the fastest horse for sure. The second-fastest could be the runner-up in the fastest heat, who never raced the other winners. So I need at least one more race. Let me work out which horses can still be in the top 3..."

Notice three things. You say your first idea even if it is wrong. You test it yourself. You state what you will do next. The interviewer can now help you if you drift.

## When you are stuck

- Say so plainly: "I'm stuck on how to use the second rope. Can I think about what state I need at the 30-minute mark?"
- Go back to small cases.
- Re-read the rules. Many puzzles hide the key in a rule you skipped ("you can light a rope from both ends").
- Ask for a hint. Taking a hint well is a positive signal. Taking it and ignoring it is a negative one.

## When you already know the answer

Be honest. Say "I've seen this one before." Then explain the reasoning properly, including why it is optimal. Expect a variant. That is why every file in this folder has a Variants section: practise those too.

## Guesstimates

Estimation questions ("How many petrol pumps in Bangalore?") are a separate style, covered in puzzle 27. The same rules apply: state assumptions, show arithmetic, sanity-check the answer.

## Common mistakes

| Mistake | Fix |
|---|---|
| Jumping to an answer without restating | Spend the first 30 seconds restating and asking questions |
| Answering only "what" | Always say why it is the minimum or the best |
| Hand-waving probability | Write out the cases or a table |
| Defending a wrong answer | Say "you're right, that breaks when..." and adjust |
| Reciting a memorised solution word for word | Explain the reasoning in your own words; interviewers spot recitation |
| Ignoring edge cases | Ask "what if the odd ball is in the group I didn't weigh?" |

## How the round is scored

Most interviewers use a rough three-level scale, even if they do not say so:

- **Weak:** no structure, guesses, cannot explain, ignores hints.
- **OK:** reaches a working answer with some help, explains it, but cannot show it is the best.
- **Strong:** structured from the start, reaches the answer with little help, proves it is optimal, handles a variant.

For SDE-2 you want "strong" on at least the classic puzzles, because they are widely known. For a puzzle you have never seen, "OK with clear thinking" is usually enough.

## How to use this folder

| Week | What to do |
|---|---|
| 1 | Puzzles 01 to 10. Try each for 15 minutes before opening hints. |
| 2 | Puzzles 11 to 20. Focus on probability and backward reasoning. |
| 3 | Puzzles 21 to 30. Then redo any you needed the solution for. |
| 4 | Mock rounds: a friend picks 2 puzzles and a variant at random. |

For each puzzle, keep a one-line note: the technique it uses and the key idea. Before an interview, read only those notes.

## Practise it

1. Pick any puzzle from this folder. Set a timer for 15 minutes. Speak your reasoning out loud, or record yourself on your phone.
2. Only open a hint when you have been stuck for 5 minutes.
3. After solving, write the technique and key idea in one line.
4. Explain the solution to a friend in under 3 minutes, including why it is optimal.
5. Do one variant from the file without looking at its answer.
