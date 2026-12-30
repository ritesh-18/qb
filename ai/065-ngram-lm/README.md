# 065 · N-gram language model

**Topic:** language modelling basics · **Why it matters:** an n-gram model is the smallest real language model. It teaches next-token probability, smoothing, perplexity and sampling, which are the same ideas you tune every day with LLMs.

Build an n-gram model over pre-tokenised sentences, then add smoothing and perplexity, then seeded generation with backoff. Write your code in `src/index.ts`.

```bash
npm test -- 065
npm run test:solution -- 065
```

Sentences are arrays of tokens. Each sentence is padded with `order - 1` copies of `BOS` (`'<s>'`) at the start and one `EOS` (`'</s>'`) at the end. Both constants are exported.

---

## L1 · Counts and probability (bigram)

```ts
const m = new NGramModel(2);
m.train([['i', 'like', 'tea'], ['i', 'like', 'coffee'], ['you', 'like', 'tea']]);
m.count(['like'], 'tea');  // 2
m.prob(['like'], 'tea');   // 2 / 3
m.count(['<s>'], 'i');     // 2
```

- `new NGramModel(order = 2, opts?: { k?: number })`. `order` must be a positive integer, or throw a `RangeError`.
- `train(sentences: string[][])` adds counts. Calling it again adds more counts to the same model. An empty sentence still counts `<s> → </s>`.
- `count(context, word)` is how often `word` followed exactly that `context`. `contextCount(context)` is how many words followed it in total.
- `prob(context, word)` with `k = 0` (the default) is `count / contextCount`. An unseen context gives `0`, not `NaN`.
- `context` must have exactly `order - 1` tokens for `count`, `contextCount` and `prob`, or throw a `RangeError`.

## L2 · Add-k smoothing and perplexity

- `vocabSize` is the number of distinct tokens the model has seen as a **next word**: every training token plus `</s>`, never `<s>`.
- With `k > 0`, `prob(context, word) = (count + k) / (contextCount + k × vocabSize)`. So an unseen word gets a small probability, an unseen context gives `1 / vocabSize`, and the probabilities over the vocabulary sum to 1.
- `k` must be a finite number `>= 0`, or the constructor throws a `RangeError`.
- `perplexity(sentences)` pads each sentence the same way as training and scores every predicted token, including each `</s>` (but not the `<s>` padding):
  `exp(-(1/N) × Σ log p)`, where `N` is the number of predicted tokens.
  - If any probability is 0, return `Infinity`.
  - No predicted tokens at all (an empty list) throws a `RangeError`.

## L3 · Generation with seeded sampling and backoff

- `nextCounts(context: string[]): { contextUsed, counts }` (any context length):
  1. Left-pad the context with `<s>` and keep its last `order - 1` tokens.
  2. Try the full context. If it was never seen, drop the oldest token and try again, down to the empty context (unigram counts). This is "stupid backoff".
  3. Return the context that worked and a **copy** of its raw next-word counts. An untrained model returns `{ contextUsed: [], counts: new Map() }`.
- `generate({ rng, maxTokens = 50, prefix = [] }): string[]`:
  - Start from `prefix` (as if the sentence began with it) and repeatedly sample the next word from `nextCounts(history).counts`.
  - **Sampling rule (so tests are deterministic):** sort the candidate words with the default `.sort()`, let `r = rng() × total`, and walk the sorted list adding counts; pick the first word where `r < runningSum`.
  - Stop when `</s>` is sampled (don't include it) or when `maxTokens` words have been generated. Return only the generated words, not the prefix.
  - An untrained model throws an `Error` whose message contains `"untrained"`. A negative or fractional `maxTokens` throws a `RangeError`.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
