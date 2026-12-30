# 050 · LLM-as-Judge Harness: Solution and analysis

## Why interviewers ask this

- **LLM judges are now a standard eval tool.** Most eval frameworks (OpenAI Evals, Ragas, DeepEval, Langfuse, Braintrust and others) let you grade outputs with a model and a rubric, because human review doesn't scale to every prompt change. The MT-Bench / Chatbot Arena paper ("Judging LLM-as-a-Judge", Zheng et al., 2023) showed strong judges can agree with people about as often as people agree with each other, and also documented the biases.
- **The known biases are the interview.** Judges prefer whichever answer is shown first (position bias), prefer longer answers (verbosity bias), and can prefer their own model's style. They also produce messy text that has to be parsed. Interviewers want to see that you design around these instead of trusting the number.
- **You must prove a judge is useful before relying on it.** Comparing it with human labels using a chance-corrected statistic like Cohen's kappa is how you do that.

**What's expected from a 2-year AI engineer:** a robust parser with retries, the position-swap trick for pairwise judging, and the ability to explain why 90% raw agreement can be worthless when one label dominates.

## The key idea

Treat the judge as an unreliable instrument and calibrate it.

```
pointwise:  case ──► prompt(rubric) ──► judge ──► parse "Score: N" ──► retry if unparseable

pairwise:   order 1: [A]=x, [B]=y ──► judge ──► v1
            order 2: [A]=y, [B]=x ──► judge ──► v2 ──► swap labels back
            v1 == v2 ? winner : tie (position bias detected)

calibrate:  judge labels vs human labels on the same cases ──► Cohen's kappa
```

Kappa corrects for agreement you'd get by luck:

```
50 cases          judge yes   judge no
human yes             20          10      po = (20 + 15) / 50 = 0.70
human no               5          15      pe = 0.5·0.6 + 0.5·0.4 = 0.50
                                          κ = (0.70 − 0.50) / (1 − 0.50) = 0.40
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Pointwise scoring | Prefer JSON, else the **last** `Score:`; range check; retry unparseable and errored calls. |
| L2 | Pairwise with swap | Run both orders, map labels back, disagreement becomes a tie and is counted. |
| L3 | Agreement | Cohen's kappa on non-null pairs; report skipped cases. |

**Why the last `Score:`.** Judges often reason first: "A score of 2 would be too harsh... Score: 4". The final one is the decision. Asking for structured output (JSON or a final line) and parsing defensively is standard. Many providers also support JSON or tool-call output modes, which make this more reliable.

**Out-of-range means invalid.** A `7` on a 1–5 scale is a sign the judge misunderstood the rubric. Clamping it to 5 would hide that.

**Position bias.** If the judge says "A" in both orders, it's preferring the first slot, not either answer. After mapping the second verdict back, the two verdicts disagree, so we record a tie and count it as inconsistent. The `inconsistent` rate is a health metric for your judge: if it's high, the judge or the rubric needs work.

**Kappa vs accuracy.** If 90% of answers are "pass", a judge that always says "pass" has 90% accuracy and kappa 0. Kappa answers "how much better than chance is this agreement?". Rough reading often used: below 0.2 slight, 0.4–0.6 moderate, above 0.6 substantial (from Landis and Koch, 1977). These bands are conventions, not laws.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). Parsing and pairwise logic:

```ts
export function parseScore(text: string, scale: Scale): number | null {
  let value: number | undefined;
  for (const m of text.matchAll(/\{[^{}]*\}/g)) {
    try {
      const obj = JSON.parse(m[0]) as unknown;
      if (obj && typeof obj === 'object' && typeof (obj as { score?: unknown }).score === 'number') {
        value = (obj as { score: number }).score;
        break;
      }
    } catch { /* not JSON, keep looking */ }
  }
  if (value === undefined) {
    const all = [...text.matchAll(/score\s*[:=]\s*(-?\d+(?:\.\d+)?)/gi)];
    const last = all[all.length - 1];
    if (last) value = Number(last[1]);
  }
  if (value === undefined || !Number.isFinite(value)) return null;
  return value >= scale.min && value <= scale.max ? value : null;
}

export async function comparePair(llm: LLM, c: PairCase): Promise<PairResult> {
  const v1 = parseVerdict(await llm(buildPairwisePrompt(c.input, c.outputA, c.outputB)));
  const v2 = swap(parseVerdict(await llm(buildPairwisePrompt(c.input, c.outputB, c.outputA))));
  if (v1 === null || v2 === null) return { id: c.id, winner: null, consistent: false, verdicts: [v1, v2] };
  if (v1 === v2) return { id: c.id, winner: v1, consistent: true, verdicts: [v1, v2] };
  return { id: c.id, winner: 'tie', consistent: false, verdicts: [v1, v2] };
}
```

Kappa:

```ts
const po = agree / n;
let pe = 0;
for (const [label, ca] of countA) pe += (ca / n) * ((countB.get(label) ?? 0) / n);
if (pe === 1) return 1;
return (po - pe) / (1 - pe);
```

## Complexity

- `parseScore`/`parseVerdict`: O(L) for reply length L.
- `runJudge`: up to `(1 + maxRetries)` LLM calls per case; the calls dominate everything.
- `comparePair`: exactly 2 calls.
- `cohensKappa`, `agreement`: O(n) time, O(number of labels) space.

## Common mistakes

1. Taking the first number in the reply, which is often from the reasoning, not the verdict.
2. Clamping out-of-range scores instead of treating them as invalid.
3. Running pairwise comparisons in one order only, so position bias silently favours one system.
4. Forgetting to map the swapped verdict back to the original labels, which turns a consistent judge into an "inconsistent" one.
5. Reporting raw agreement without kappa on imbalanced labels.
6. Treating `null` scores as 0, which drags averages down because of parsing failures, not quality.
7. Validating a judge on a handful of examples, or on examples the rubric was tuned on.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| prompt includes rubric, case, scale; reference only when set | The judge gets everything it needs. |
| last `Score:` wins; decimals; `=` form | Robust parsing of reasoning-then-verdict replies. |
| JSON score preferred; string score ignored | Structured output first, types checked. |
| missing or out of range → null | Invalid output isn't silently accepted. |
| runJudge in order | Basic harness. |
| retries: success on 2nd attempt, thrown errors, give up | Retry rules and error reporting. |
| pairwise prompt slots | The swap test depends on a known layout. |
| parseVerdict last match, `**B**`, tie, none | Robust verdict parsing. |
| fair judge consistent | Swap logic maps labels back correctly. |
| always-"A" judge becomes an inconsistent tie | Position bias is detected. |
| unparseable verdict → null | Invalid comparisons are separated out. |
| summarizePairs counts and win rate | Ties count as half; invalid excluded. |
| textbook kappa 0.4; perfect; negative; single label | The formula and its edge cases. |
| 90% accuracy, kappa 0 | Why kappa matters. |
| agreement skips nulls; input checks | Real-data handling. |

## How to test

```bash
cd practice/ai
npm test -- 050
npx vitest 050                  # watch mode
npx vitest run 050 -t "L2"      # one level
npm run test:solution -- 050
```

## Follow-up questions to expect

- **"How do you reduce verbosity bias?"** Tell the judge to ignore length in the rubric, compare answers of similar length, or measure it: check whether the judge's preference correlates with length difference on pairs humans rated equal.
- **"Should the judge be the same model as the system under test?"** Preferably not, because models tend to favour their own style. Use a different, strong model, and validate it against human labels regardless.
- **"Scores on a 1–10 scale are noisy. What would you do?"** Use a small scale (1–5 or pass/fail) with a concrete description of each level, ask for reasoning before the score, use temperature 0, and average several samples if the budget allows.
- **"How do you keep the judge honest over time?"** Keep a fixed human-labelled calibration set. Re-run kappa whenever the judge model, prompt or rubric changes, and alert if it drops.
- **"Kappa for ordinal scores?"** Plain kappa treats 4 vs 5 as badly as 1 vs 5. Weighted kappa (linear or quadratic weights) gives partial credit for near misses, and Spearman correlation is another option for numeric scores.
