# 087 · Ingestion Job Queue

**Topic:** RAG ingestion pipelines · **Why it matters:** before anyone can search a document it has to be parsed, chunked, embedded and stored. Doing that for thousands of files means limited concurrency (embedding APIs have rate limits), retries for flaky calls, a place for documents that keep failing, and no paying twice for the same content.

Build an in-process job queue for document ingestion. The processing function, the sleep used for backoff, and the hash are all injected. Write your code in `src/index.ts`.

```bash
npm test -- 087
npm run test:solution -- 087
```

---

## L1 · Enqueue docs, process with concurrency

```ts
const q = new IngestionQueue({ concurrency: 4, process: async (doc) => { /* chunk + embed + store */ } });
q.enqueue({ id: 'a.pdf', content: '...' }); // 'queued'
await q.drain();                            // resolves when everything is finished
```

- `new IngestionQueue({ process, concurrency, ... })`. `concurrency` must be an integer ≥ 1, otherwise throw a `RangeError`.
- `enqueue(doc)` adds the doc to a FIFO queue and returns `'queued'`. Work starts right away: if a slot is free, `process(doc, attempt)` is called **synchronously inside `enqueue`** (`attempt` starts at 1).
- At most `concurrency` calls to `process` run at once. When one finishes, the next waiting doc starts immediately.
- `drain()` returns a promise that resolves when nothing is waiting and nothing is running. It resolves immediately if the queue is idle. It never rejects. The queue can be used again after draining.

## L2 · Retries with a dead-letter queue (DLQ)

- If `process` throws or rejects, retry the same doc. Before attempt `n + 1`, wait `await sleep(backoffMs(n))`.
  - `maxAttempts` (default `3`) is the total number of attempts. It must be an integer ≥ 1, otherwise `RangeError`.
  - `backoffMs` defaults to `attempt => 100 * 2 ** (attempt - 1)`, so the waits are 100, 200, ...
  - `sleep` defaults to a real `setTimeout`. Tests inject one that resolves at once.
  - The doc keeps its concurrency slot while it waits.
- After the last failed attempt, the doc goes to the DLQ. `deadLetters()` returns `{ doc, error, attempts }[]` in failure order, where `error` is the last error's `message`.
- `retryDeadLetters()` moves every DLQ doc back to the end of the queue with fresh attempts, and returns how many it moved.

## L3 · Idempotency by content hash, and progress reporting

- Each doc gets a key `hash(doc.content)` (default: SHA-256 hex from `node:crypto`; tests may inject their own).
- `enqueue` returns `'duplicate'` and does nothing else if a doc with the same key is **waiting, running, or already succeeded**. The id doesn't matter, only the content. Content whose doc ended in the DLQ may be enqueued again.
- `progress()` returns `{ total, queued, inFlight, succeeded, failed, skipped }`:
  - `queued`: waiting. `inFlight`: running. `succeeded`: finished OK. `failed`: currently in the DLQ. `skipped`: number of `'duplicate'` results so far.
  - `total = queued + inFlight + succeeded + failed`.
- `onProgress(listener)` calls `listener(progress())` after **every** change: a doc queued or skipped, started, succeeded, moved to the DLQ, or retried from the DLQ. It returns an unsubscribe function.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
