# 059 · Naive Bayes Text Classifier

**Topic:** text classification · **Why it matters:** Naive Bayes is the fastest strong baseline for spam, intent and topic classification. Before paying for an LLM classifier, an AI engineer should know what a 50-line model trained in milliseconds can already do, and how to explain its decisions.

Build a multinomial Naive Bayes classifier over words. Pure TypeScript, no libraries. Write your code in `src/index.ts`.

```bash
npm test -- 059
npm run test:solution -- 059
```

---

## L1 · Multinomial Naive Bayes with Laplace smoothing

```ts
const nb = new NaiveBayes().fit(['win money now', 'meeting at noon'], ['spam', 'ham']);
nb.predict('free money');        // 'spam'
nb.wordProb('money', 'spam');    // (1 + 1) / (3 + 1 × 6)
```

- `tokenize(text)`: lowercase, then return every run of letters, combining marks and digits (`/[\p{L}\p{M}\p{N}]+/gu`). `'Win $100 NOW!!'` → `['win', '100', 'now']`. The marks matter for scripts like Devanagari: `'नमस्ते'` must stay one token.
- `new NaiveBayes({ alpha = 1 })`: `alpha` must be `> 0`, otherwise `RangeError`.
- `fit(docs, labels) → this`: different lengths or no documents → `RangeError`. Count, per class, how many documents it has and how often each word appears. The **vocabulary** is every word seen in training.
- `classes`: the class names, sorted. `vocabularySize`: number of distinct words.
- `prior(cls)`: documents in `cls` / all documents.
- `wordProb(word, cls)`: `(count(word, cls) + alpha) / (totalWords(cls) + alpha × |V|)`. This works for unseen words too (count 0). An unknown class → `RangeError`.
- `predict(text)`: the class with the highest `log prior + Σ log wordProb(w)` over the tokens of `text`. **Tokens that aren't in the vocabulary are skipped.** On a tie, the class that comes first in `classes`. Before `fit`, throw an `Error` containing `"fitted"`.

## L2 · Log-probabilities and unseen words

- `predictLogProba(text) → Record<class, number>`: the **normalised** log posterior, `log P(c | text)`. Compute the joint log scores as in `predict`, then normalise with **log-sum-exp**, never by exponentiating raw scores.
- `predictProba(text) → Record<class, number>`: `exp` of the above. Values sum to 1.
- Unseen words are ignored, so `'money zzz'` gives exactly the same result as `'money'`. An empty text returns the priors.
- A document with thousands of words must still give the right answer and finite log-probabilities. (Multiplying 4,000 probabilities underflows to 0.)

## L3 · Explaining the model

- `topFeatures(cls, k) → { word, score }[]`: the `k` words that most indicate `cls`.
  - `score = log P(w | cls) − log P(w | rest)`, where **rest** pools the word counts and totals of every other class into one, smoothed the same way (same `alpha`, same `|V|`).
  - Sorted by score descending, then word ascending. Unknown class → `RangeError`.
- `explain(text, k = 5) → { predicted, runnerUp, contributions }`:
  - `predicted` and `runnerUp` are the best and second-best classes by posterior (ties: class order).
  - For each **distinct** in-vocabulary word in `text`: `contribution = count_in_text × (log P(w | predicted) − log P(w | runnerUp))`.
  - Return the top `k` contributions, sorted descending, then by word.
  - The sum of **all** contributions plus `log(prior(predicted) / prior(runnerUp))` equals the log-odds between the two classes.
- Both methods throw an `Error` containing `"2 classes"` if the model has fewer than two classes.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
