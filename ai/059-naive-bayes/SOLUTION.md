# 059 · Naive Bayes Text Classifier: Solution and analysis

## Why interviewers ask this

- **It's the baseline you should beat before using an LLM.** Classic spam filters used Naive Bayes, and it's still a strong first model for intent and topic detection. If a fine-tuned LLM only beats it by a little, the LLM may not be worth its cost and latency.
- **It tests probability basics that show up everywhere in AI work:** priors, smoothing, log space and log-sum-exp. The same tricks appear in language model log-probabilities, beam search scores and evaluation metrics.
- **Explainability is a real product requirement.** Support teams want to know why a ticket was flagged. Naive Bayes can answer exactly, word by word, which is a good contrast with black-box LLM classifiers.

**What's expected from a 2-year AI engineer:** correct counting and Laplace smoothing (L1), all scoring in log space with proper normalisation (L2), and clear, correct explanations (L3). You should be able to say what "naive" means and when the assumption hurts.

## The key idea

Bayes' rule, with the "naive" assumption that words are independent given the class:

```
P(c | doc) ∝ P(c) × Π P(w | c)    over the words w in the doc
```

**Smoothing.** Without it, a word that never appeared in class `c` has `P(w | c) = 0`, and one unlucky word wipes out the class completely. Laplace smoothing pretends every word was seen `alpha` extra times in every class:

```
P(w | c) = (count(w, c) + alpha) / (total(c) + alpha × |V|)
```

**Log space.** A product of thousands of probabilities like 0.01 underflows to exactly 0 in floating point, and then every class ties. Logs turn the product into a sum:

```
score(c) = log P(c) + Σ log P(w | c)
```

**Log-sum-exp.** To turn scores into probabilities, you need `exp(score_c) / Σ exp(score_j)`. The scores can be −4000, and `exp(−4000) = 0`. Subtract the max first:

```
log Σ exp(s_j) = m + log Σ exp(s_j − m),   m = max_j s_j
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Counting, smoothing, predict | Per-class word maps; vocabulary from training; skip unseen words; sorted classes for deterministic ties. |
| L2 | Normalised log posteriors | Never leave log space; log-sum-exp; unseen words carry no evidence. |
| L3 | Top features, explanations | Log-ratio against the pooled "rest"; per-word contributions that add up exactly to the decision. |

**Why skip words outside the vocabulary.** A word never seen in training has the same smoothed probability `alpha / (total + alpha|V|)` in every class *only if* the classes have the same total word count. They usually don't, so including unseen words would quietly favour the class with fewer words. scikit-learn's `CountVectorizer` drops unknown words for the same reason. Treating them as "no evidence" is the clean choice.

**Why explanations add up.** The log-odds between two classes is `log prior ratio + Σ_words count × (log P(w|a) − log P(w|b))`. Each term is one word's contribution, so the explanation is exact, not an approximation. That's a property to mention in an interview, because most explanation methods for neural models are approximations.

**Pooled "rest" for top features.** With more than two classes, "most indicative of `bill`" should compare against everything that isn't `bill`. Pooling the other classes' counts gives a single comparison per word.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The scoring core:

```ts
private logWordProb(word: string, cls: string): number {
  const count = this.wordCounts.get(cls)!.get(word) ?? 0;
  return Math.log((count + this.alpha) / (this.totalWords.get(cls)! + this.alpha * this.vocab.size));
}

private jointLog(text: string): Map<string, number> {
  const tokens = tokenize(text).filter((w) => this.vocab.has(w));
  const out = new Map<string, number>();
  for (const c of this._classes) {
    let s = Math.log(this.prior(c));
    for (const w of tokens) s += this.logWordProb(w, c);
    out.set(c, s);
  }
  return out;
}
```

Normalising with log-sum-exp:

```ts
const max = Math.max(...joint.values());
let sum = 0;
for (const v of joint.values()) sum += Math.exp(v - max);
const logZ = max + Math.log(sum);
for (const c of this._classes) out[c] = joint.get(c)! - logZ;
```

## Complexity

With N training tokens, C classes, |V| vocabulary words and a document of length L:

- `fit`: O(N) time, O(C × |V|) space in the worst case (sparse maps store only seen pairs).
- `predict`, `predictLogProba`: O(L × C).
- `topFeatures`: O(|V| log |V| + total counts) for scoring and sorting.
- `explain`: O(L × C) for scoring plus O(u log u) to sort u distinct words.

For production speed you'd precompute `log P(w | c)` into a table once after `fit`, so prediction is just lookups and additions.

## Common mistakes

1. Multiplying probabilities instead of adding logs. It works on short test sentences and fails on real emails.
2. No smoothing, or smoothing with `alpha × (number of words in the class)` instead of `alpha × |V|`.
3. Normalising with `exp(score) / Σ exp(score)` directly, which divides 0 by 0 for long documents.
4. Treating unseen words as evidence, which biases towards the class with fewer total words.
5. Counting each word once per document (Bernoulli NB) while claiming to implement multinomial NB. Both are valid models, but they're different.
6. Tokenising with `/\w+/`, which only matches ASCII letters and splits words like "café" and "नमस्ते". Hindi letters use combining marks (`\p{M}`), so `\p{L}` alone isn't enough.
7. Explanations that compare against "all other classes" for one word and the runner-up for another, so the numbers don't add up.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| tokenize, including Hindi and accents | Unicode-aware tokens; marks kept inside words. |
| classes, priors, vocabulary | Counting is correct. |
| wordProb by hand | The exact smoothing formula, including unseen words. |
| obvious predictions | End-to-end behaviour. |
| alpha changes smoothing | The parameter is wired through. |
| bad input | Validation. |
| predictProba by hand | Correct normalisation. |
| log and non-log agree | Consistent APIs. |
| unseen words, empty text | No evidence from unknown words; priors for empty input. |
| 4,000-token document | Log space and log-sum-exp; no underflow. |
| predict before fit | Clear error. |
| top features, ties | Log-ratio definition and deterministic order. |
| pooled rest with 3 classes | The "rest" definition. |
| explain top words | Correct contributions and order. |
| contributions add up | The explanation is exact. |
| needs 2 classes | Validation. |

## How to test

```bash
cd practice/ai
npm test -- 059
npx vitest 059                  # watch mode
npx vitest run 059 -t "L2"      # one level
npm run test:solution -- 059
```

## Follow-up questions to expect

- **"The independence assumption is clearly false. Why does Naive Bayes still work?"** Classification only needs the right class to have the highest score, not accurate probabilities. The errors from the assumption often affect all classes similarly. The probabilities themselves are usually overconfident, so don't use them as calibrated confidence without recalibrating.
- **"How would you update the model with new labelled data every day?"** It's just counts. Add the new counts to the existing ones; no retraining from scratch. That also makes it easy to run per-customer models.
- **"When would you pick Naive Bayes, logistic regression on embeddings, or an LLM?"** Naive Bayes for tiny budgets, very little data, or when you need instant updates and exact explanations. Logistic regression on embeddings when meaning matters more than exact words (synonyms, paraphrases). An LLM when the task needs reasoning or the labels change often and you can't collect training data.
- **"How do you handle very common words like 'the'?"** They have similar probabilities in every class, so they contribute little. You can remove stop words, use TF-IDF weighting, or limit the vocabulary to words that appear in at least a few documents.
- **"How would you detect that the model is getting worse in production?"** Track the share of tokens that are out of vocabulary, the distribution of predicted classes, and accuracy on a small labelled sample each week. A rising out-of-vocabulary rate is an early sign of drift.
