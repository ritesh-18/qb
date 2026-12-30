# 041 · LLM and embedding request batcher

**Topic:** throughput, batching · **Why it matters:** embedding APIs accept many texts per call. Sending one request per text wastes your request-per-minute limit and adds network overhead; batching is the cheapest speed-up in a RAG ingestion pipeline.

Callers ask for one embedding at a time. Your batcher collects those requests and sends them to an **injected** `embedBatch` function in batches. Write your code in `src/index.ts`.

```bash
npm test -- 041
npm run test:solution -- 041
```

---

## L1 · Batch by size or wait time

```ts
const batcher = new EmbedBatcher({ embedBatch, maxBatchSize: 100, maxWaitMs: 20 });
const [v1, v2] = await Promise.all([batcher.embed('first text'), batcher.embed('second text')]);
// one call: embedBatch(['first text', 'second text'])
```

- `embedBatch(texts)` returns a promise of one result per text, in the same order. In L1 every result is a `number[]`.
- `new EmbedBatcher({ embedBatch, maxBatchSize, maxWaitMs })`. `maxBatchSize < 1` throws a `RangeError`.
- `embed(text)` queues the text and returns a promise of its vector.
  - When the queue reaches `maxBatchSize`, send it **straight away** (synchronously inside `embed`).
  - Otherwise, the first item in an empty queue starts a `setTimeout` of `maxWaitMs`. Later items **don't** reset it. When it fires, send whatever is queued.
- If `embedBatch` throws, or returns a different number of results than texts, every item in that batch rejects. For the count mismatch, the error message contains `length`.
- `flush()` sends whatever is queued now (and cancels the timer), then resolves when every batch already sent has finished.
- `stats()` returns `{ batches, items }`: the number of `embedBatch` calls and the total texts sent in them.

## L2 · Split batches by token limit

Providers limit a batch by total tokens as well as by count.

- `planBatches(tokenCounts, maxBatchSize, maxBatchTokens = Infinity)` is a pure function. It splits items, in order, into groups of indices. Start a new group when the current one already has `maxBatchSize` items, or when adding the next item would make its total tokens exceed `maxBatchTokens`. A total exactly equal to the limit fits. An item larger than `maxBatchTokens` throws a `RangeError`.
- Options `maxBatchTokens` (default `Infinity`) and `countTokens(text)` (default `Math.ceil(text.length / 4)`).
- `embed(text)` rejects with a `RangeError` straight away, without queueing, if the text alone is over `maxBatchTokens`.
- When the queued tokens reach or exceed `maxBatchTokens`, send at once. Whenever the batcher sends the queue, it splits it with `planBatches` and calls `embedBatch` once per group.

## L3 · Per-item errors, and retrying only the failures

- A result may be an `Error` instead of a vector, meaning that one item failed (for example, a content filter). That item rejects with that error. The other items resolve normally.
- Option `maxRetries` (default `0`). After a call, collect the items that failed (a per-item `Error`, or every item if the call threw or returned the wrong count). If retries are left, call `embedBatch` again **with only those items**, straight away. Items that succeed resolve at once and don't wait for their neighbours' retries. After the last retry, each still-failing item rejects with its latest error.
- `flush()` also waits for retries. `stats()` counts retry calls and retried texts.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
