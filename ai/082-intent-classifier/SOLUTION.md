# 082 · Intent Classifier (embedding kNN): Solution and analysis

## Why interviewers ask this

- **Routing is everywhere in LLM products.** A support assistant decides whether a message is a refund request, an order-tracking question or small talk before it picks a prompt, a tool or a human queue. Calling a large model for every routing decision is slow and costly. An embedding classifier answers in milliseconds for a fraction of the price.
- **It tests whether you understand embeddings as geometry.** Cosine similarity, averaging vectors into a centroid, and why a zero vector is a special case are basic ideas you need for RAG, semantic caching and deduplication too.
- **The "unknown" case is the real product problem.** A classifier that always picks *some* intent will confidently send "my cat is sick" to the refund flow. Knowing when to say "I don't know" separates a demo from a production system.

**What they expect from a 2-year AI engineer:** a correct centroid classifier with clean cosine handling (L1), a threshold with a clear rule at the boundary and a sensible fallback (L2), and the idea of spending human labelling effort where the model is unsure (L3). You should be able to say when you would switch to a fine-tuned classifier or an LLM with few-shot examples.

## The key idea

Each intent becomes **one point**: the average of its example embeddings. A new message goes to the closest point by angle (cosine).

```
            ▲ "money"
            │   ● refund centroid
            │  /
            │ /  ← query "money back" is closest in angle to refund
            │/________● tracking centroid
            └──────────────────▶ "package"
```

Comparing with one centroid per intent is a "nearest centroid" classifier. Comparing with every example and voting is kNN. Centroids are cheaper (one comparison per intent) and smooth out noisy examples. kNN copes better when an intent has several different phrasings that don't average well. Mention both.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Centroids and cosine classify | Keep a running **sum and count** per intent, so adding an example is O(d) and the centroid is `sum / n`. Embed the query once. |
| L2 | Unknown threshold, ranked scores | Strict `<` for unknown, so the boundary is clear. Deterministic tie-break by name. Reserve the name `unknown`. |
| L3 | Margin sampling | Uncertainty = top1 − top2. Skip already labelled texts and duplicates. Stable sort for ties. |

### Why a running sum, not a stored list of vectors
You only ever need the mean. Storing `sum` and `n` means adding an example never rescans old ones. If you later need kNN, store the vectors too. If you need to delete examples, subtract from the sum.

### How to choose the threshold
The threshold is not a universal number. Cosine scores depend on the embedding model: some models put almost every pair of sentences above 0.7. Choose it from data. Take a labelled validation set that includes out-of-scope messages, sweep the threshold, and pick the point that gives the precision you need on in-scope intents. The tests use 0.5 because the keyword embedder makes the numbers easy to reason about.

### Why margin, not "lowest top score"
A low top score means "far from everything", which is often just junk or out-of-scope text. A small **margin** means "close to two intents at once", which is exactly where a new label moves the decision boundary. That's margin sampling, one of the standard active-learning strategies. Others are least-confidence and entropy over a softmax of the scores.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core:

```ts
scores(text: string): Prediction[] {
  if (this.sums.size === 0) throw new Error('no intents: add examples first');
  const q = this.embed(text); // once
  const out: Prediction[] = [];
  for (const name of this.sums.keys()) out.push({ intent: name, score: cosine(q, this.centroid(name)!) });
  return out.sort((a, b) => b.score - a.score || (a.intent < b.intent ? -1 : a.intent > b.intent ? 1 : 0));
}

classify(text: string): Prediction {
  const best = this.scores(text)[0]!;
  if (this.threshold !== undefined && best.score < this.threshold) return { intent: UNKNOWN, score: best.score };
  return best;
}

pickUncertain(texts: string[], k: number): string[] {
  // ...validate, dedupe, skip labelled...
  return candidates.sort((a, b) => a.m - b.m).slice(0, k).map((c) => c.text);
}
```

## Complexity

With `I` intents, embedding dimension `d`, and `n` texts in a pool:

- `addExample`: one embed call plus O(d).
- `classify` / `scores`: one embed call plus O(I × d) for the cosines, plus O(I log I) to sort.
- `pickUncertain`: n embed calls plus O(n × I × d), plus O(n log n) to sort.
- Space: O(I × d) for the sums, plus the set of labelled texts.

## Common mistakes

1. Dividing by zero in cosine when a vector is all zeros. You get `NaN`, and `NaN` comparisons silently break sorting.
2. Embedding the query once per intent inside the loop. With 50 intents that's 50 paid API calls for one message.
3. Recomputing centroids from all stored examples on every classify call.
4. Using `<=` for the threshold in one place and `<` in another, so the boundary depends on the code path.
5. No tie-break, so the same message can route differently between runs or after a refactor.
6. Picking "uncertain" samples that were already labelled, or picking the same text twice, which wastes the labeller's time.
7. Mixing embeddings from two models, or two versions of one model, in the same classifier. The dimension check catches the obvious case. Same-size but different models won't be caught, so store the model name with the centroids.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| cosine identical / orthogonal / opposite / zero | The maths is right, and zero vectors don't produce `NaN`. |
| cosine length mismatch | Mixed-model bugs fail loudly. |
| classifies to the nearest intent | The basic routing works on realistic messages. |
| centroid is the mean | You averaged, not summed or picked the last example. |
| no intents / empty name | Invalid states fail with clear errors. |
| embeds once per classify | No hidden cost blow-up. |
| scores sorted, ties by name | Output is deterministic. |
| below threshold → unknown; equal → accepted | The boundary rule is exactly as specified. |
| reserved name, dimension mismatch | Guards against confusing or corrupt data. |
| margin and pickUncertain ordering | Margin sampling works, with stable ties. |
| skips labelled and duplicate texts | No wasted labelling effort. |
| k = 0, k too big, negative k, one intent | Edge cases. |

## How to test

```bash
cd practice/ai
npm test -- 082
npx vitest 082                  # watch mode
npx vitest run 082 -t "L2"      # one level
npm run test:solution -- 082
```

## Follow-up questions to expect

- **"When would you use an LLM instead?"** When intents are many, change often, or need reasoning ("cancel the second item but keep the first"). A common pattern is a cascade: the embedding classifier handles confident cases, and messages with a low score or a small margin go to an LLM with few-shot examples.
- **"How do you handle hundreds of intents?"** Put the centroids in a vector index (HNSW or a vector database) and fetch the top few, or use a hierarchy: first a coarse category, then the intent inside it.
- **"How would you evaluate it?"** A held-out labelled set with out-of-scope examples. Report per-intent precision and recall and a confusion matrix, plus the unknown rate. Watch the confusion matrix for pairs of intents that are always mixed up. That usually means the intents should be merged or need better examples.
- **"What about multi-intent messages?"** Return every intent above the threshold instead of only the best, or split the message into clauses first. Downstream logic must then handle more than one action.
- **"How do you keep it fresh?"** Log production messages with their scores, send low-margin ones to labellers (L3), add them as examples, and re-run the evaluation before shipping the new centroids. Version the centroids with the embedding model name.
