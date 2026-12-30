# 054 · Beam Search Decoder

**Topic:** decoding · **Why it matters:** translation, speech-to-text, constrained generation and many "return the top 3 candidates" features use beam search, and its length bias is a classic source of too-short outputs.

Write greedy decoding and beam search over a **mock** next-token model. Pure TypeScript, no libraries. Write your code in `src/index.ts`.

```bash
npm test -- 054
npm run test:solution -- 054
```

The model is a function:

```ts
type NextTokenModel = (tokens: readonly number[]) => number[];
```

It receives the **prompt followed by the tokens generated so far** and returns one **log-probability** per token id (index = token id). A log-probability of `-Infinity` means "impossible": never create a candidate for it.

---

## L1 · Greedy decoding

```ts
greedyDecode(model, [/* prompt */], { maxTokens: 20, eosId: 0 }); // e.g. [5, 9, 2]
```

- `greedyDecode(model, prompt, { maxTokens, eosId }) → number[]`: the generated tokens, **without the prompt**.
- At each step call `model([...prompt, ...generated])` and pick the token with the highest log-probability. On a tie, pick the **lowest token id**.
- If the picked token is `eosId`, stop. EOS is **not** included in the output.
- Stop after `maxTokens` steps. `maxTokens: 0` returns `[]` without calling the model.
- `maxTokens` must be an integer `>= 0`, otherwise throw a `RangeError`.

## L2 · Beam search with length normalisation

`beamSearch(model, prompt, { beamWidth, maxTokens, eosId, lengthPenalty? }) → Hypothesis[]`

```ts
interface Hypothesis {
  tokens: number[];   // generated tokens, without EOS
  logProb: number;    // sum of log-probs of every generated token, INCLUDING the EOS step
  length: number;     // number of generated tokens INCLUDING EOS
  score: number;      // logProb / max(1, length) ** lengthPenalty
  finished: boolean;  // true if it ended with EOS, false if it hit maxTokens
}
```

The algorithm, exactly:

1. Start with one live beam: no tokens, `logProb = 0`.
2. Each step (at most `maxTokens` steps, and only while there are live beams): expand **every** live beam with **every** possible token (skip `-Infinity`). A candidate's `logProb` is the beam's `logProb` plus the token's log-prob.
3. Sort candidates by `logProb` descending. Ties: compare token arrays lexicographically, smaller first.
4. Keep the first `beamWidth` candidates. Any that end in `eosId` become **finished** hypotheses. The others are the new live beams. (So live beams can shrink below `beamWidth`. That's fine here.)
5. When the loop ends, live beams become **unfinished** hypotheses.
6. Return the hypotheses sorted by `score` descending (ties: higher `logProb`, then lexicographically smaller tokens), at most `beamWidth` of them.

- `lengthPenalty` (often called alpha) defaults to **1**. `0` means raw log-probability, which favours short outputs.
- `beamWidth` must be an integer `>= 1`, otherwise `RangeError`. `maxTokens` follows the L1 rule.
- With `beamWidth: 1` the best hypothesis equals the greedy output.

## L3 · Stop sequences, n-best and diversity

New options for both functions or for `beamSearch` only:

- `stopSequences?: number[][]` (both functions): after adding a token, if the generated tokens **end with** any stop sequence, the hypothesis is finished and the stop sequence is **removed** from `tokens`. For beam search, `length` and `logProb` still include the stop tokens.
- `numReturn?: number` (beam search): return at most this many hypotheses. Default `beamWidth`. Must be an integer in `[1, beamWidth]`, otherwise `RangeError`.
- **De-duplication**: two hypotheses can have the same `tokens` (for example one ended with EOS and one with a stop sequence). Keep only the better one in the sorted order. De-duplicate **before** cutting to `numReturn`.
- `diversityPenalty?: number` (default 0): change step 4 so candidates are picked **one at a time**. A candidate's adjusted value is `logProb − diversityPenalty × (number of candidates already picked in this step whose last token is the same)`. Each time, pick the highest adjusted value (ties: the earlier one in the sorted order). The stored `logProb` stays the real, un-penalised value.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
