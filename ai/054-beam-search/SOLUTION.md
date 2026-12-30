# 054 · Beam Search Decoder: Solution and analysis

## Why interviewers ask this

- **It shows you understand generation as a search problem.** A language model gives a distribution over the next token. Producing a whole sequence means searching a tree that grows by a factor of the vocabulary size at every step. Greedy and beam search are the two simplest ways to cut that tree down.
- **It still matters in production.** Machine translation systems, speech recognition (Whisper's decoder supports beam search), code completion that shows several suggestions, and constrained generation all use beams. Chat LLMs mostly sample instead, but you need beam search to explain why.
- **It has well-known traps:** the length bias, duplicate outputs, beams that all look the same, and stop sequences that span several tokens.

**What's expected from a 2-year AI engineer:** a correct greedy loop with a model mock (L1), a beam search that keeps exactly `beamWidth` candidates per step, ranks them deterministically and normalises by length (L2), and practical extras such as stop sequences and n-best output (L3). You should be able to explain when you'd use sampling instead.

## The key idea

Greedy commits to the best token at each step. That can lose the best sentence:

```
               ┌─ A (0.5) ─┬─ B (0.4) ─ EOS (1.0)     total 0.20   ← greedy path
start ─────────┤           └─ ...
               └─ B (0.4) ─── EOS (0.9)               total 0.36   ← best sentence
```

Beam search keeps the `k` best **partial** sequences at each step, so the slightly worse first token "B" survives long enough to win.

Work in **log-probabilities**: multiplying many probabilities underflows to 0, while adding logs stays accurate.

**The length bias.** Every extra token multiplies by a probability below 1, so every extra token makes the log-probability more negative. Raw beam search prefers short outputs, often an immediate EOS. Length normalisation divides by `length^alpha`:

```
""        p = 0.5     log = -0.69   length 1   score(alpha=1) = -0.69
"A A A"   p = 0.405   log = -0.90   length 4   score(alpha=1) = -0.23  ← wins
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Greedy decode | Pass prompt + generated to the model; lowest id wins ties; EOS not in output. |
| L2 | Beam search, length penalty | Expand all beams, sort with a deterministic tie-break, keep `beamWidth`; finished hypotheses leave the beam. |
| L3 | Stop sequences, n-best, de-dup, diversity | Check the suffix after every token; trim the stop sequence; de-dup by visible tokens; penalise repeated last tokens within a step. |

**Why a deterministic tie-break.** With mock models, ties are common. In real systems they're rarer but happen (quantised models, identical prompts). Without a rule, two runs can return different "best" answers, and tests become flaky.

**Finished hypotheses leave the beam.** Once a candidate picks EOS, expanding it further is meaningless. This version lets the live beam shrink when finished candidates take slots. Hugging Face's implementation instead looks at `2 × beamWidth` candidates so it can keep `beamWidth` live beams. Mention this as the production refinement.

**When to stop.** This version runs until no live beams remain or `maxTokens` is reached. Production decoders stop earlier: once they have `beamWidth` finished hypotheses and no live beam can still beat the worst of them. That saves model calls, which are the expensive part.

**Stop sequences.** A stop sequence can span several tokens, such as `"\n\nUser:"`. Checking only the last token misses it. Checking the suffix after every token catches it. APIs such as OpenAI's remove the stop sequence from the returned text, and this solution does the same.

**Diversity.** Beam search is famous for returning n-best lists that differ by one comma. A diversity penalty (a simplified form of Diverse Beam Search by Vijayakumar et al.) makes a token less attractive each time another beam in the same step has already chosen it. The penalty only affects *selection*; the stored log-probability stays honest so that scores remain comparable.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core of one beam step:

```ts
const candidates: Beam[] = [];
for (const beam of live) {
  const lp = model([...prompt, ...beam.tokens]);
  lp.forEach((l, t) => {
    if (l !== -Infinity) candidates.push({ tokens: [...beam.tokens, t], logProb: beam.logProb + l });
  });
}
candidates.sort((a, b) => b.logProb - a.logProb || lexCompare(a.tokens, b.tokens));

// pick one at a time; each pick makes the same last token less attractive
while (picked.length < beamWidth && pool.length > 0) {
  let bestIdx = 0, bestAdj = -Infinity;
  pool.forEach((c, i) => {
    const adj = c.logProb - diversityPenalty * (usedLast.get(c.tokens.at(-1)!) ?? 0);
    if (adj > bestAdj) { bestAdj = adj; bestIdx = i; }
  });
  const [c] = pool.splice(bestIdx, 1);
  picked.push(c!);
  usedLast.set(c!.tokens.at(-1)!, (usedLast.get(c!.tokens.at(-1)!) ?? 0) + 1);
}
```

Then each picked candidate either finishes (EOS or stop sequence, trimmed) or stays live. At the end, sort by `score = logProb / max(1, length) ** alpha`, de-duplicate by `tokens.join(',')`, and cut to `numReturn`.

## Complexity

With beam width k, vocabulary size V and maximum length T:

- Greedy: T model calls, O(T × V) work outside the model.
- Beam search: up to k model calls per step, so O(k × T) calls. Building and sorting candidates is O(k V log(k V)) per step. Real decoders take the top k of each beam's distribution first (O(V) each), which leaves only k² candidates to sort.
- Copying token arrays costs O(T) per candidate. Production code shares prefixes (a tree of back-pointers) instead of copying.
- With diversity, picking is O(k × kV) per step in this simple version.

The model calls dominate in practice. That's why real systems batch the k beams into one forward pass and reuse the KV cache (stored attention keys and values) for shared prefixes.

## Common mistakes

1. Multiplying probabilities instead of adding log-probabilities, which underflows to 0 for long sequences.
2. Keeping the top k **per beam** instead of the top k over **all** candidates.
3. Leaving finished hypotheses in the beam and expanding them past EOS.
4. Forgetting length normalisation, then wondering why the model "always answers too briefly".
5. Checking only the last token against stop sequences, which misses multi-token stops.
6. Storing the diversity-penalised value as the log-probability, which makes final scores meaningless.
7. Comparing hypotheses with an unstable tie-break, so results change between runs.
8. Including the prompt in the returned tokens.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| greedy stops at EOS | Basic loop; EOS not returned. |
| prompt + generated passed to model | The model gets the full context each step. |
| maxTokens and 0 | Bounded loop; no wasted calls. |
| greedy ties | Lowest id wins. |
| beam finds what greedy misses | The point of beam search. |
| beamWidth 1 = greedy | Consistency check. |
| alpha 0 vs alpha 1 | The length bias and its fix, with exact scores. |
| unfinished hypotheses | maxTokens cut-off is reported, not lost. |
| sorted, at most beamWidth | Output contract. |
| bad options | Validation. |
| stop sequence in greedy and beam | Multi-token suffix check and trimming. |
| numReturn | n-best limit. |
| de-duplication | Same visible text from two paths appears once. |
| diversity off vs on | The penalty changes selection, not the stored log-probability. |

## How to test

```bash
cd practice/ai
npm test -- 054
npx vitest 054                  # watch mode
npx vitest run 054 -t "L2"      # one level
npm run test:solution -- 054
```

## Follow-up questions to expect

- **"Why don't chat LLMs use beam search?"** Beam search finds high-probability text, and for open-ended writing the most probable text is often bland and repetitive. Sampling with temperature and top-p gives more natural answers. Beam search fits tasks with one right answer, such as translation or transcription.
- **"How would you make beam search fast on a GPU?"** Run all beams as one batch, take the top k per beam with a partial sort, keep beams as back-pointers instead of copied arrays, and reorder the KV cache instead of recomputing it.
- **"How do you force the output to be valid JSON or one of a fixed set of labels?"** Constrained decoding: before choosing candidates, set the log-probability of every token that would break the grammar to `-Infinity`. Beam search then only explores valid prefixes. Libraries such as Outlines and llama.cpp's grammars do this.
- **"Beams keep returning near-duplicates. What are your options?"** A diversity penalty as here, group-based diverse beam search, or sampling several outputs instead and de-duplicating them.
- **"When can you stop early?"** When you have `beamWidth` finished hypotheses and the best live beam's score, even with a perfect future, can't beat the worst finished one. With length normalisation that bound is approximate, which is why libraries expose an `early_stopping` setting.
