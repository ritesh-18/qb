# 082 · Intent Classifier (embedding kNN)

**Topic:** classification with embeddings · **Why it matters:** routing a user message to the right flow (refund, tracking, small talk, escalate) is the first step of most support bots and agents, and doing it with embeddings is cheaper and faster than an LLM call.

Build an intent classifier that compares a message's embedding with the average embedding of each intent's examples. The embedder is injected, so tests use a tiny keyword-count function instead of a real model. Write your code in `src/index.ts`.

```bash
npm test -- 082
npm run test:solution -- 082
```

---

## L1 · Nearest centroid by cosine

```ts
const c = new IntentClassifier({ embed });
c.addExample('refund', 'I want a refund');
c.addExample('refund', 'give my money back');
c.addExample('tracking', 'where is my package');
c.classify('I want my money back'); // { intent: 'refund', score: 0.8... }
```

- `cosine(a: number[], b: number[]): number`. Standard cosine similarity. If either vector is all zeros, return `0`. If the lengths differ, throw a `RangeError`.
- `new IntentClassifier({ embed, threshold? })`, where `embed: (text: string) => number[]` is synchronous.
- `addExample(intent, text)` embeds `text` and adds it to that intent. The intent name is trimmed. An empty name throws an `Error` whose message contains `"intent"`.
- `centroid(intent)` returns the **mean** of that intent's example vectors, or `undefined` for an unknown intent.
- `intents()` returns the intent names sorted alphabetically.
- `classify(text)` returns `{ intent, score }` for the intent whose centroid has the highest cosine with the text. If there are no intents yet, throw an `Error` whose message contains `"no intents"`.
- Embed the query **once** per `classify` call. Embedding calls cost money in production.

## L2 · Threshold for unknown intent

- `scores(text): Prediction[]` returns every intent with its score, sorted by score descending. Ties are broken by intent name ascending.
- If `threshold` is set and the best score is **strictly below** it, `classify` returns `{ intent: UNKNOWN, score: bestScore }`. `UNKNOWN` is the exported constant `'unknown'`. A score equal to the threshold is accepted.
- `addExample('unknown', ...)` throws an `Error` whose message contains `"reserved"`.
- All vectors must have the same length. If an example's vector has a different length from earlier ones, throw a `RangeError`.

## L3 · Active learning: pick the most uncertain examples

Labelling is expensive. Ask humans to label the messages the classifier is least sure about.

- `margin(text)`: the best score minus the second best score. A small margin means the model is torn between two intents. Needs at least two intents, otherwise throw an `Error` whose message contains `"two intents"`.
- `pickUncertain(texts, k)` returns up to `k` texts with the **smallest margin first**. Equal margins keep input order.
  - Skip duplicates in `texts` (keep the first) and skip texts that were already added with `addExample`.
  - `k` must be a non-negative integer, otherwise throw a `RangeError`. Also needs at least two intents (same error as `margin`).

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
