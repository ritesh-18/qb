# 050 · LLM-as-Judge Harness

**Topic:** using an LLM to grade LLM output · **Why it matters:** for open-ended answers there's no exact string to compare against, so teams use a strong model as a grader. Judges are cheap and fast, but they are biased and noisy. A harness that parses robustly, controls for position bias and measures agreement with people is what makes their scores trustworthy.

Build a pointwise judge with a rubric, then a pairwise comparison that swaps positions, then agreement statistics against human labels. Write your code in `src/index.ts`. The judge LLM is an injected mock: `type LLM = (prompt: string) => Promise<string>`.

```bash
npm test -- 050
npm run test:solution -- 050
```

---

## L1 · Run a judge over cases with a rubric and parse the score

```ts
const rubric = { name: 'helpfulness', criteria: 'Is the answer correct and complete?', scale: { min: 1, max: 5 } };
const results = await runJudge(llm, rubric, [{ id: 'c1', input: 'What is 2+2?', output: 'It is 4.' }]);
// [{ id: 'c1', score: 5, raw: 'Score: 5', attempts: 1 }]
```

- `buildJudgePrompt(rubric, case)` returns a prompt that contains the rubric `name`, the `criteria`, the case `input` and `output`, the text `Reference answer:` followed by the reference **only if** `case.reference` is set, and an instruction to end with `Score: <integer from MIN to MAX>` using the scale numbers.
- `parseScore(text, scale)` returns a number or `null`:
  1. if the text contains a flat JSON object (`{...}` with no nested braces) that parses and has a **numeric** `score`, use the first such object;
  2. otherwise use the **last** match of `score`, optional spaces, `:` or `=`, optional spaces, then a number (case-insensitive, decimals allowed);
  3. return `null` if nothing is found or the number is outside `[min, max]`.
- `runJudge(llm, rubric, cases, { maxRetries = 1 })` grades cases **one at a time, in order**. For each case it makes up to `1 + maxRetries` attempts and stops at the first parseable score. A thrown error also counts as a failed attempt. The result is `{ id, score, raw, attempts }`, plus `error` only when `score` is `null`: the thrown error's message if the last attempt threw, otherwise `'unparseable score'`. `raw` is the last reply, or `''` if the last attempt threw.

## L2 · Pairwise comparison with position swap

- `buildPairwisePrompt(input, first, second)` contains the input, then `[A]\n<first>\n\n[B]\n<second>\n\n` followed by an instruction to end with `Verdict: A`, `Verdict: B` or `Verdict: tie`.
- `parseVerdict(text)` returns `'A' | 'B' | 'tie' | null` from the **last** match of `verdict`, `:` or `=`, optional `**`, then `A`, `B` or `tie` (case-insensitive).
- `comparePair(llm, { id, input, outputA, outputB })` calls the judge **twice**: once with `outputA` first, once with `outputB` first. Map the second verdict back to the original labels (A↔B, tie stays). Then:
  - either verdict `null` → `winner: null`, `consistent: false`;
  - both agree → that winner, `consistent: true`;
  - they disagree → `winner: 'tie'`, `consistent: false`.

  Return `{ id, winner, consistent, verdicts: [first, secondMappedBack] }`.
- `summarizePairs(results)` returns `{ aWins, bWins, ties, inconsistent, invalid, winRateB }`. `invalid` counts `winner: null`; `inconsistent` counts non-null winners with `consistent: false`; `winRateB = (bWins + 0.5 × ties) / (aWins + bWins + ties)`, or `0` if that's 0.

## L3 · Agreement with human labels (Cohen's kappa)

- `cohensKappa(a, b)` for two equal-length label arrays (strings or numbers):
  `po` = share of positions where the labels are equal; `pe = Σ over labels of P_a(label) × P_b(label)`; `κ = (po - pe) / (1 - pe)`. If `pe` is 1 (both raters used one and the same label everywhere), return `1`. Different lengths or empty arrays throw a `RangeError`.
- `agreement(judge, human)` where `judge` may contain `null` (no score): drop those positions, then return `{ n, skipped, accuracy, kappa }` with `accuracy = po`. If nothing is left, `{ n: 0, skipped, accuracy: 0, kappa: 0 }`. Different lengths throw a `RangeError`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
