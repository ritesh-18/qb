# 053 · Logits Sampling: Solution and analysis

## Why interviewers ask this

- **Every LLM API exposes these knobs**, and most production bugs about output quality come back to them: an agent that loops on the same tool call, a summariser that repeats a phrase, a classifier that answers differently on each run, JSON that breaks because temperature was too high.
- **It checks that you understand what the model actually outputs.** A model produces a score per token. Everything else (temperature, nucleus sampling, penalties, bans) is ordinary code that runs on top of those scores. That code is small enough to write in an interview.
- **It touches numerics.** A naive softmax returns `NaN` for large logits. Spotting that is a basic sign of care with floating point.

**What's expected from a 2-year AI engineer:** a stable softmax, a correct pipeline order (temperature, then top-k, then top-p), deterministic tests through an injected RNG, and an accurate explanation of why repetition penalty treats negative logits differently. You should also be able to say which settings you'd use for extraction (temperature 0) versus brainstorming (higher temperature with top-p).

## The key idea

Sampling is a pipeline of transformations on logits, followed by one draw.

```
logits ─► penalties / bias ─► ÷ temperature ─► top-k mask ─► top-p mask ─► softmax ─► draw r, walk CDF
```

Masking by setting a logit to `-Infinity` is the cleanest trick: `exp(-Infinity) = 0`, so the token disappears from the softmax and the remaining probabilities renormalise automatically.

**Stable softmax.** `exp(1000)` is `Infinity`, and `Infinity / Infinity` is `NaN`. Since `softmax(x) = softmax(x - c)` for any constant `c`, subtract the max first. The largest term becomes `exp(0) = 1` and nothing overflows.

**Inverse-CDF sampling.** With probabilities `[0.2, 0.5, 0.3]` the cumulative sums are `[0.2, 0.7, 1.0]`.

```
r ∈ [0, 0.2)   → token 0
r ∈ [0.2, 0.7) → token 1
r ∈ [0.7, 1)   → token 2
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Softmax, argmax | Subtract the max. `-Infinity` means "removed". First index wins ties. |
| L2 | Temperature, top-k, top-p, seeded draw | Mask with `-Infinity`; fixed order of steps; inject the RNG; greedy doesn't touch the RNG. |
| L3 | Repetition, presence, frequency penalties, logit bias | Pure function that returns new logits; ban with `-Infinity`; validate token ids. |

**Temperature.** Dividing logits by `T < 1` stretches the differences, so the top token dominates. `T > 1` squeezes them, so the distribution flattens. `T = 0` would divide by zero, so treat it as argmax. Providers do the same.

**Top-k vs top-p.** Top-k always keeps k tokens, even when the model is very sure (one token at 99%) or very unsure (thousands of plausible tokens). Top-p adapts: when the model is sure, the nucleus can be a single token; when it's unsure, it widens. That's why top-p is the common default. Including the token that crosses the threshold matters: with `topP = 0.4` and a top token at 0.5, you keep one token, never zero.

**Why the order is fixed.** Top-p after temperature gives a different nucleus from top-p before temperature. Libraries document their order; Hugging Face's default processors apply temperature, then top-k, then top-p. Matching a known order makes results comparable.

**Repetition penalty and the sign trap.** The CTRL paper's penalty divides the logit by θ > 1. But if the logit is negative, dividing makes it *larger* (−2 / 2 = −1), which *encourages* the token. The fix used in practice is to multiply negative logits instead. The test with `[4, -2, 1]` checks this.

**Presence vs frequency.** OpenAI documents both: presence is a flat penalty for having appeared at all (it nudges towards new topics), frequency grows with each repeat (it suppresses loops). Repetition penalty is multiplicative, the other two are additive.

**Logit bias.** OpenAI's API accepts bias from −100 to 100, where −100 effectively bans a token. Setting `-Infinity` makes the ban exact. It's used to stop a model from emitting a word, or to force a classifier to pick only from label tokens.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function softmax(logits: number[]): number[] {
  const max = Math.max(...logits);
  if (max === -Infinity) throw new RangeError('every logit is -Infinity');
  const exps = logits.map((x) => Math.exp(x - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}
```

```ts
// top-p: walk tokens by probability, keep until the running total reaches topP
const probs = softmax(out);
const keep = new Set<number>();
let cum = 0;
for (const i of rank(probs)) {
  keep.add(i);
  cum += probs[i];
  if (cum >= topP - EPS) break; // the token that crosses the line is kept
}
out = out.map((x, i) => (keep.has(i) ? x : -Infinity));
```

```ts
// repetition + presence + frequency, once per distinct token
for (const [id, n] of counts) {
  let x = out[id];
  x = x > 0 ? x / repetitionPenalty : x * repetitionPenalty;
  x -= presencePenalty + frequencyPenalty * n;
  out[id] = x;
}
```

## Complexity

With vocabulary size V (often 50k to 200k in real models):

- `softmax`, `argmax`, temperature, the draw: O(V).
- top-k and top-p here: O(V log V) because of the sort. Production code uses a partial sort or a heap for top-k (O(V log k)), and many GPU kernels sort once and reuse the order for both.
- `applyPenalties`: O(V + g) for g generated tokens (copying the logits plus counting).
- Space: O(V) for the new logits array.

One note: `Math.max(...logits)` spreads the array into function arguments, which can throw a stack error for very large arrays in some engines. For a 200k vocabulary, use a loop.

## Common mistakes

1. Softmax without subtracting the max, which returns `NaN` for large logits.
2. Dividing negative logits by the repetition penalty, which rewards repeated tokens instead of penalising them.
3. Top-p that excludes the token crossing the threshold, which can leave an empty set.
4. Treating `temperature: 0` as a division, which produces `Infinity` and `NaN`.
5. Using `Math.random()` directly, so tests are flaky and bugs can't be reproduced.
6. Applying the repetition penalty once per occurrence instead of once per distinct token, which compounds and crushes common words like "the".
7. Mutating the caller's logits array.
8. Comparing floats exactly in top-p (`cum >= 0.8`), where `0.5 + 0.3` from a softmax might be `0.7999999999`.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| softmax sums to 1 | Basic correctness. |
| huge logits | Max subtraction is in place. |
| `-Infinity` handling | Masking works; all-masked input fails loudly. |
| argmax ties | First index wins, which keeps greedy deterministic. |
| mulberry32 determinism | Reproducible runs per seed. |
| temperature 0 doesn't call rng | Greedy is truly deterministic and cheap. |
| inverse-CDF boundaries | Exact draw rule in index order. |
| temperature sharpen and flatten | Division by T, in the right direction. |
| top-k ties | Deterministic tie-break. |
| top-p prefixes | Crossing token kept; tolerance for float error. |
| frequency over 20k draws | The sampler matches the distribution. |
| filtered tokens never sampled | Masking reaches the draw. |
| repetition penalty sign | The negative-logit trap. |
| once per distinct token | No compounding. |
| presence vs frequency | Flat vs per-occurrence. |
| logit bias and ban | Additive bias, exact ban. |
| no mutation, bad ids | Safe API. |

## How to test

```bash
cd practice/ai
npm test -- 053
npx vitest 053                  # watch mode
npx vitest run 053 -t "L2"      # one level
npm run test:solution -- 053
```

## Follow-up questions to expect

- **"Is temperature 0 fully deterministic in production?"** Not always. GPU floating-point arithmetic can differ between batches, and providers may batch your request with others, so two near-tied tokens can flip. Use a seed parameter if the provider supports one, and design evals to tolerate small differences.
- **"Your agent keeps calling the same tool in a loop. Would you raise the frequency penalty?"** Only as a last resort. Penalties act on tokens, not on actions, so they also penalise legitimate repeated words such as JSON keys. Fix it in the loop: detect repeated tool calls with the same arguments and stop or change the prompt.
- **"How would you make the model answer only 'yes' or 'no'?"** Use `logitBias` to ban everything except the label tokens, or use the provider's structured output or constrained decoding. Then read the two label probabilities as a confidence score.
- **"Top-k = 50 and top-p = 0.9 together: what happens?"** Both filters apply, so you keep the intersection. Top-k caps the long tail, and top-p trims further when the model is confident.
- **"How is min-p different?"** Min-p keeps tokens whose probability is at least `min_p × p_max`. It scales with the model's confidence like top-p but is simpler to compute: no sort, one pass.
