# 065 · N-gram language model: Solution and analysis

## Why interviewers ask this

- **It checks that you understand what an LLM actually outputs.** An LLM is a much better model of `P(next token | previous tokens)`. Building a tiny one makes words like "logits", "perplexity", "temperature" and "sampling" concrete instead of magic.
- **Perplexity is still a standard metric.** People report it when comparing tokenisers, fine-tunes and quantised models. You should know it's the exponent of the average negative log-likelihood, and why lower is better.
- **It's a clean LLD problem.** Counts tables, padding, an edge case (0/0), a numerical trap (underflow), and determinism through an injected random number generator.

**What's expected from a 2-year AI engineer:** correct counts with padding (L1), smoothing that keeps a proper distribution and a log-space perplexity (L2), and deterministic sampling with backoff (L3). Then a clear explanation of why n-grams lost to neural models (sparsity, no long context) and where they still help (fast baselines, spell-check, keyboard suggestions, data filtering).

## The key idea

### 1. Count, then divide
```
corpus: <s> i like tea </s> | <s> i like coffee </s> | <s> you like tea </s>

after "like":  tea 2, coffee 1     → P(tea | like) = 2/3
after "<s>":   i 2, you 1          → P(i | <s>)    = 2/3
```

### 2. Smoothing fixes zeros
Without smoothing, one unseen pair makes a whole sentence's probability 0. Add-k pretends every word was seen `k` extra times after every context:

```
P(w | ctx) = (count(ctx, w) + k) / (count(ctx) + k × V)
```

Adding `k × V` to the bottom keeps the probabilities summing to 1, which the test checks.

### 3. Perplexity
```
perplexity = exp( -(1/N) × Σ log P(token_i | context_i) )
```

It's roughly "how many choices was the model torn between at each step". A perplexity of 2 means the model was as unsure as a fair coin flip at every token. Work in **log space**: multiplying hundreds of small probabilities underflows to 0.

### 4. Backoff for generation
If the trigram context was never seen, there's nothing to sample from. Back off to the bigram context, then the unigram. For generation we use the raw counts of the longest seen context. That's "stupid backoff", from Brants et al. (2007) at Google, which skips proper normalisation because it works well at very large scale. It's fine for sampling, but don't use it for perplexity.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Counts, MLE probability | Pad with `order-1` `<s>` and one `</s>`; store counts for **every** context length during training; unseen context gives 0. |
| L2 | Add-k, vocabulary, perplexity | `V` includes `</s>` but not `<s>`; sum of logs; `Infinity` for a zero probability. |
| L3 | Backoff and sampling | Longest seen context; sorted candidates plus an injected `rng`, so the same seed gives the same text. |

**Why store every context length at L1?** It costs a bit more memory but makes backoff a lookup instead of a recount. This is the "plan for the next level" move interviewers like to see.

**Why sort candidates before sampling?** Map iteration order depends on insertion order, which depends on training order. Sorting makes generation depend only on the counts and the seed. It's the same reason LLM APIs offer a `seed` parameter, and also why that parameter is "best effort": parallel floating-point maths on GPUs isn't perfectly reproducible.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The parts that matter:

```ts
train(sentences: string[][]): void {
  const pad = this.order - 1;
  for (const tokens of sentences) {
    const seq = [...new Array<string>(pad).fill(BOS), ...tokens, EOS];
    for (let i = pad; i < seq.length; i++) {
      const word = seq[i]!;
      this.vocab.add(word);
      for (let m = 0; m <= pad; m++) {          // every context length, for backoff
        const key = seq.slice(i - m, i).join(SEP);
        // ...increment table[key][word] and totals[key]
      }
    }
  }
}

prob(context: string[], word: string): number {
  // ...c = count, total = contextCount
  if (this.k === 0) return total === 0 ? 0 : c / total;
  return (c + this.k) / (total + this.k * this.vocab.size);
}

nextCounts(context: string[]) {
  const history = pad === 0 ? [] : [...new Array<string>(pad).fill(BOS), ...context].slice(-pad);
  for (let m = history.length; m >= 0; m--) {
    const ctx = history.slice(history.length - m);
    const next = this.table.get(ctx.join(SEP));
    if (next && next.size > 0) return { contextUsed: ctx, counts: new Map(next) };
  }
  return { contextUsed: [], counts: new Map() };
}
```

## Complexity

Let `T` be the number of training tokens and `n` the order.

- `train`: O(T × n²) as written (slicing contexts); O(T × n) with rolling keys.
- `count`, `prob`: O(n) to build the key, then O(1).
- `perplexity`: O(N × n) for N predicted tokens.
- `nextCounts`: O(n²) lookups at worst, plus copying the counts.
- `generate`: O(maxTokens × (n² + C log C)), where C is the number of candidates (because of the sort).
- Memory: O(T × n) entries in the worst case. Real n-gram models prune rare n-grams.

## Common mistakes

1. Forgetting `</s>`, so the model never learns to stop and generation always runs to `maxTokens`.
2. Counting `<s>` as part of the vocabulary, which changes `V` and the smoothed probabilities.
3. Returning `NaN` for an unseen context with `k = 0` (that's `0/0`).
4. Multiplying probabilities instead of summing logs.
5. Using `Math.random()` inside the model, so tests and bug reports can't be reproduced.
6. Smoothing without `k × V` in the denominator, so probabilities no longer sum to 1.
7. Evaluating perplexity on the training data and calling it a quality score. Always use held-out text.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| counts with padding | `<s>` and `</s>` handled; contextCount right. |
| MLE probability, unseen context = 0 | The basic formula and the 0/0 trap. |
| incremental training | `train` adds counts instead of resetting. |
| empty sentence | Padding still produces a count. |
| order and context validation | Specific `RangeError`s. |
| vocabSize | `</s>` in, `<s>` out. |
| add-k sums to 1 | Smoothing is a real distribution, even for unseen contexts. |
| hand-computed perplexity | Formula, `N` including `</s>`, log-space maths. |
| Infinity vs finite | What smoothing buys you. |
| sampling with fixed rng | The exact sorted-cumulative rule. |
| same seed, maxTokens | Determinism and the stop rule. |
| backoff and padding | Longest seen context wins; short contexts mean sentence start. |
| prefix with unseen words | Backoff during generation. |
| untrained model | Fails loudly. |

## How to test

```bash
cd practice/ai
npm test -- 065
npx vitest 065                  # watch mode
npx vitest run 065 -t "L2"      # one level
npm run test:solution -- 065
```

## Follow-up questions to expect

- **"How does this relate to temperature and top-k in LLMs?"** The LLM gives a score (logit) for each token. Temperature divides the logits before softmax. Top-k and top-p cut the candidate list before sampling. Our `sample` is the last step of that pipeline, with counts instead of softmax probabilities.
- **"Better smoothing than add-k?"** Kneser-Ney, which uses how many different contexts a word appears in, not just raw counts. It was the standard for n-gram models before neural ones.
- **"Where are n-grams still used?"** Keyboard suggestions, spell-check, fast baselines, and data filtering for LLM training. KenLM n-gram models have been used to score and filter web text by perplexity, for example in the CCNet pipeline.
- **"Why did neural models win?"** Sparsity: most long n-grams are never seen, and n-grams can't share knowledge between similar words. Embeddings generalise, and transformers use thousands of tokens of context instead of two or three.
- **"Is perplexity comparable across models?"** Only with the same tokeniser and test set. Different tokenisers split text into different numbers of tokens, so per-token perplexity changes. Use bits per byte or per character to compare across tokenisers.
