# 041 · LLM and embedding request batcher: Solution and analysis

## Why interviewers ask this

- **Ingestion is where RAG systems spend their time and money.** Indexing a few hundred thousand document chunks with one API call per chunk hits rate limits within minutes. OpenAI's embeddings endpoint accepts an array of inputs, Cohere's and Voyage's accept lists of texts, and self-hosted models on GPUs are much faster on batches. Batching is the standard fix.
- **It's the DataLoader pattern.** Facebook's `dataloader` library for GraphQL does exactly this: collect single requests during a short window, send them as one, and hand each caller its own result. Interviewers like it because it mixes promises, timers and error handling in about 100 lines.
- **Partial failure is the real test.** In a batch of 100, one text may fail. Failing all 100 wastes work; retrying all 100 wastes money. Only retrying the failures is what production code does.

**What they expect from a 2-year AI engineer:** a correct size-or-time batcher (L1), token-aware splitting (L2), and per-item error handling with targeted retries (L3). Mention that for large offline jobs you'd use the provider's batch API instead, which is cheaper and asynchronous.

## The key idea

Each caller gets a promise right away. Their `resolve` and `reject` functions wait in a queue until the batch they're in comes back:

```
embed('a') ─┐
embed('b') ─┼─▶ queue [a, b, c] ──(full, or 20 ms after 'a')──▶ embedBatch(['a','b','c'])
embed('c') ─┘                                                         │
                                                   results [va, Error, vc]
                                                         │
            resolve(va)   retry ['b'] ──▶ embedBatch(['b']) ──▶ resolve(vb)   resolve(vc)
```

Two triggers send a batch: it's **full** (by count or by tokens), or the **oldest** item has waited `maxWaitMs`. The timer starts with the first item and isn't reset, so no caller waits longer than `maxWaitMs` for its batch to leave. Resetting the timer on each new item would let a steady stream of requests delay the first one forever.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Size or time batching | Promises with stored `resolve`/`reject`; send synchronously when full; one timer from the first item. |
| L2 | Token-aware splitting | A pure, greedy `planBatches` function; reject a too-big text at once instead of sending a doomed request. |
| L3 | Per-item errors, retries | Results can be `Error`s; resolve successes at once; retry only failures, up to `maxRetries`. |

### Why `planBatches` is a separate pure function
It holds all the tricky boundary rules (exactly at the limit, an empty list, an item that never fits) and it has no timers or promises, so it's trivial to test. The batcher just calls it whenever it sends. Keeping policy apart from plumbing like this is a good habit to show in an LLD interview.

### Why a whole-batch failure still retries per item
If `embedBatch` throws (a 503, a timeout), every item failed, so all of them are retried. If it returns a wrong number of results, we can't trust which result belongs to which text, so that's also a whole-batch failure. In both cases the retry logic is the same: collect the failed items, send them again.

### Retrying straight away
This version retries immediately, to keep the focus on batching. In production you'd put a backoff (see question 039) between retries, and only retry errors that can succeed later: a timeout or a 429 yes, a content-policy rejection no.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). Splitting:

```ts
export function planBatches(tokenCounts: number[], maxBatchSize: number, maxBatchTokens = Infinity): number[][] {
  const batches: number[][] = [];
  let current: number[] = [], tokens = 0;
  tokenCounts.forEach((t, i) => {
    if (t > maxBatchTokens) throw new RangeError(`item ${i} can never fit`);
    if (current.length > 0 && (current.length >= maxBatchSize || tokens + t > maxBatchTokens)) {
      batches.push(current); current = []; tokens = 0;
    }
    current.push(i); tokens += t;
  });
  if (current.length) batches.push(current);
  return batches;
}
```

Queueing and the triggers:

```ts
embed(text: string): Promise<number[]> {
  const tokens = this.countTokens(text);
  if (tokens > this.maxBatchTokens) return Promise.reject(new RangeError('text too large'));
  return new Promise((resolve, reject) => {
    this.queue.push({ text, tokens, resolve, reject });
    this.queuedTokens += tokens;
    if (this.queue.length >= this.maxBatchSize || this.queuedTokens >= this.maxBatchTokens) this.dispatch();
    else if (!this.timer) this.timer = setTimeout(() => this.dispatch(), this.maxWaitMs);
  });
}
```

Running a batch and retrying only the failures:

```ts
private async run(items: Item[], attempt: number): Promise<void> {
  let results: ItemResult[];
  try {
    results = await this.embedBatch(items.map((i) => i.text));
    if (results.length !== items.length) throw new Error('length mismatch');
  } catch (e) {
    results = items.map(() => toError(e));
  }
  const failed: Array<{ item: Item; error: Error }> = [];
  results.forEach((r, i) => (r instanceof Error ? failed.push({ item: items[i]!, error: r }) : items[i]!.resolve(r)));
  if (!failed.length) return;
  if (attempt < this.maxRetries) return this.run(failed.map((f) => f.item), attempt + 1);
  for (const { item, error } of failed) item.reject(error);
}
```

## Complexity

- **embed:** O(1) amortised, plus the token count of the text.
- **Sending:** O(q) to split q queued items. Each item is sent at most `maxRetries + 1` times.
- **Latency:** at most `maxWaitMs` of extra waiting per item, plus the API call. Choose `maxWaitMs` from your latency budget: a few milliseconds for a user's search query, longer for background ingestion.
- **Space:** O(queued + in-flight items).

## Common mistakes

1. Resetting the timer on every new item, so a busy stream delays the first item without limit.
2. Not sending when the batch is full, so a big burst waits for the timer anyway.
3. Matching results to callers by anything other than position, or not checking the result count, so a caller gets someone else's vector. In search, that's a silent and serious bug.
4. Failing the whole batch because one item failed.
5. Retrying the whole batch when only one item failed, which re-embeds (and re-pays for) the others.
6. Queueing a text that can never fit the token limit, so every batch it lands in fails.
7. Forgetting to clear the timer on `flush`, which fires a pointless empty batch later and keeps Node processes alive.
8. Letting successful items wait for slow retries of their neighbours.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| full batch sent at once | The size trigger is synchronous. |
| sent maxWaitMs after the first item | The timer isn't reset by later items; exact boundary at 49 and 50 ms. |
| new batch, new timer | State is reset correctly after sending; `stats`. |
| flush | Empty flush is safe; flush sends and waits; no timers left. |
| batch throws or wrong count | Every item rejects, with a clear message for the mismatch. |
| planBatches splits | Greedy, order-preserving, exact-limit and empty cases. |
| planBatches never-fit | `RangeError`. |
| token trigger and split | Reaching the token limit sends immediately, in groups that fit. |
| oversized text | Rejected without an API call. |
| default counter | `ceil(length / 4)` and the exact-limit trigger. |
| per-item failure | One bad text doesn't fail its neighbours. |
| retries only failed items | The retry call contains just the failures; `stats` counts it. |
| successes don't wait | Neighbours resolve before a slow retry finishes. |
| whole-batch failure | Every item is retried, and the last error is reported. |
| flush waits for retries | `flush` means everything has settled. |

## How to test

```bash
cd practice/ai
npm test -- 041
npx vitest 041                  # watch mode
npx vitest run 041 -t "L2"      # one level
npm run test:solution -- 041
```

## Follow-up questions to expect

- **"How do you pick maxBatchSize and maxWaitMs?"** Size from the provider's limits (count and tokens per request) and from measurement: past some size, latency per batch grows without improving throughput. Wait time from the latency budget of the slowest caller you serve. Interactive queries and bulk ingestion often get separate batchers.
- **"Two callers send the same text in one batch. Should you embed it twice?"** No. Deduplicate inside the batch and give both callers the same vector. Better still, put a cache in front, keyed by a hash of the model name and the text, since re-embedding unchanged chunks is a common waste during re-indexing.
- **"How do you ingest ten million chunks?"** Use the provider's batch API, or run many batchers concurrently under an RPM and TPM limiter (question 040), with a durable queue so a crash doesn't lose progress, and write vectors to the database in bulk.
- **"Does batching work for chat completions too?"** Not as one API call, because each chat request is separate. But the same pattern applies to self-hosted models: servers such as vLLM use continuous batching on the GPU to serve many requests together, which is why their throughput is much higher than one-at-a-time inference.
- **"What happens if the process crashes with items in the queue?"** Their promises are lost, and the callers see errors or hang. For in-request batching that's acceptable. For ingestion, the source of truth should be a durable job queue, with the batcher acknowledging jobs only after the vectors are stored.
