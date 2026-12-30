# 053 · Logits Sampling

**Topic:** decoding · **Why it matters:** `temperature`, `top_p`, `top_k`, `frequency_penalty` and `logit_bias` are parameters you set on every LLM call. Knowing exactly what they do to the logits is how you debug repetitive, boring or random outputs.

Turn a vector of logits (raw model scores, one per token in the vocabulary) into a chosen token id. Pure TypeScript, no libraries. All randomness comes from an injected `rng: () => number` that returns values in `[0, 1)`. Write your code in `src/index.ts`.

```bash
npm test -- 053
npm run test:solution -- 053
```

---

## L1 · Stable softmax and argmax

```ts
softmax([1, 2, 3]);         // [0.090, 0.245, 0.665]
softmax([1000, 1000]);      // [0.5, 0.5], no NaN
softmax([0, -Infinity]);    // [1, 0]
argmax([1, 5, 5, 2]);       // 1 (first maximum)
```

- `softmax(logits)`: `exp(x_i) / Σ exp(x_j)`. It must not overflow for logits like 1000. Subtract the max first.
- A logit of `-Infinity` gets probability exactly 0. If **every** logit is `-Infinity`, throw a `RangeError`.
- `argmax(xs)`: index of the largest value; on ties, the **first** one.
- Both throw a `RangeError` on an empty array.

## L2 · Temperature, top-k and top-p with a seeded RNG

- `mulberry32(seed) → () => number`: a deterministic RNG. The same seed gives the same sequence; values are in `[0, 1)`. (Look up "mulberry32"; it's a few lines.)
- `filterLogits(logits, { temperature?, topK?, topP? }) → number[]`: returns new logits where removed tokens are `-Infinity`. Apply the steps in this order:
  1. **Temperature** (default 1): divide every logit by it. `temperature: 0` means greedy: keep only the argmax logit (unchanged), set all others to `-Infinity`, and skip the remaining steps.
  2. **Top-k**: keep the `topK` largest logits. Ties are broken by lower index. If `topK >= vocab size`, nothing is removed.
  3. **Top-p** (nucleus): compute softmax of what's left, sort by probability (ties: lower index first), and keep tokens until the running total is `>= topP` (use a tolerance of `1e-9`). The token that crosses the line **is kept**. `topP: 1` removes nothing.
- `sample(logits, opts, rng) → number`:
  - If `temperature` is 0, return the argmax and **don't call `rng`**.
  - Otherwise filter, take softmax, draw `r = rng()` once, and walk tokens in **index order** adding probabilities. Return the first index where `r < cumulative`. If rounding leaves you at the end, return the last token with non-zero probability.
- Throw a `RangeError` for `temperature < 0`, `topK` that isn't an integer `>= 1`, or `topP` outside `(0, 1]`.

## L3 · Repetition penalty, presence and frequency penalties, logit bias

`applyPenalties(logits, opts) → number[]` returns new logits (never mutate the input). Options:

- `generated: number[]`: the token ids generated so far.
- `repetitionPenalty` (default 1): for each **distinct** token in `generated`, if its logit is `> 0` divide by the penalty, otherwise multiply by it. Must be `> 0`, otherwise `RangeError`.
- `presencePenalty` (default 0): subtract once from every token that appears in `generated`.
- `frequencyPenalty` (default 0): subtract `frequencyPenalty × count` for each token.
- `logitBias: Record<tokenId, bias>`: applied last. Add the bias to that logit. A bias of `-100` or lower sets the logit to `-Infinity` (the token is banned).
- A token id in `generated` or `logitBias` outside `[0, logits.length)` throws a `RangeError`.

The output can be passed straight into `sample`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
