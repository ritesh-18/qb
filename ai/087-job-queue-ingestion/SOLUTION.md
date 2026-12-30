# 087 · Ingestion Job Queue: Solution and analysis

## Why interviewers ask this

- **Ingestion is where RAG systems spend most of their engineering time.** Loading 50,000 PDFs means calling a parser, a chunker and an embedding API for each one. Embedding APIs have rate limits, parsers crash on odd files, and someone always re-uploads the same folder. The questions here are the ones you hit in the first week.
- **It tests async control flow in JavaScript.** Limiting concurrency without a library, knowing when "everything is done", and keeping one failure from stopping the rest are real skills, and many candidates get them subtly wrong.
- **It tests production habits:** retries with backoff, a dead-letter queue instead of silent loss, idempotency so a retry or re-upload doesn't double-bill you, and progress so users see "312 of 1,000 files indexed".

**What they expect from a 2-year AI engineer:** a correct worker pool with `drain` (L1), retries and a DLQ with clear semantics (L2), and content-hash idempotency with progress events (L3). Then the step up: in production this queue lives in Redis, SQS, BullMQ or a workflow engine, so it survives restarts.

## The key idea

A **pump** function starts jobs while there are free slots. Every finished job frees a slot and calls the pump again. "Idle" means nothing waiting and nothing running, and that's when `drain` resolves.

```
enqueue ─▶ [waiting FIFO] ─▶ pump: while inFlight < concurrency → start job
                                             │
                           job finishes ─────┘ (inFlight--, pump again)
                           job fails N times ─▶ DLQ
```

Idempotency uses the **content**, not the id: two different file names with the same text are the same work, and the same file name with edited text is new work.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Worker pool and drain | A pump loop plus an `inFlight` counter. `drain` resolves on the idle transition. Start synchronously when a slot is free. |
| L2 | Retries and DLQ | Retry inside the worker with injected sleep. Keep the slot while backing off. Store the last error message. |
| L3 | Content hash and progress | One `active` set (waiting or running) and one `done` set. DLQ content can come back. Emit a snapshot on every state change. |

### Why keep the slot during backoff
If the embedding API is returning errors, holding slots slows the whole pipeline down, which is what you want when a dependency is struggling. The alternative, re-queueing with a "not before" time, keeps the pipeline busy with other docs but needs a timer and a delayed queue. Both are fine. Be ready to explain the choice.

### Why the DLQ stores the error
At 2 a.m. the question is "why did these 40 files fail?". Without the error message, the only answer is to run them again and watch. Production DLQs also store the stack, the time and the attempt count.

### Why hash the content
Re-uploads, retried webhooks and overlapping sync jobs all produce the same content again. Embedding it twice costs money and creates duplicate chunks, which then crowd out other results at search time. A content hash catches all of these whatever the id is. Note that `active` and `done` are separate: a doc in the DLQ is in neither, so a re-upload can fix it.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core:

```ts
private pump() {
  while (this.inFlight < this.opts.concurrency && this.waiting.length > 0) {
    const job = this.waiting.shift()!;
    this.inFlight++;
    this.emit();
    void this.run(job);
  }
  if (this.isIdle()) { /* resolve every drain() waiter */ }
}

private async run(job: Job) {
  for (let attempt = 1; ; attempt++) {
    try {
      await this.opts.process(job.doc, attempt);
      this.succeeded++; this.done.add(job.key);
      break;
    } catch (e) {
      if (attempt >= this.opts.maxAttempts) { this.dlq.push({ /* doc, message, attempt */ }); break; }
      await this.opts.sleep(this.opts.backoffMs(attempt));
    }
  }
  this.active.delete(job.key);
  this.inFlight--;
  this.emit();
  this.pump();
}
```

## Complexity

- `enqueue`: O(1) plus one hash of the content (O(content length)).
- Starting a job: `shift()` on an array is O(n) in the worst case. For very large queues, use a ring buffer or a linked list for O(1).
- `progress`: O(1). `deadLetters`: O(DLQ size).
- Space: O(waiting + DLQ) for jobs, plus one hash per distinct content in `done`. The `done` set grows forever here. In production it would be a database table or a TTL'd key-value store.

## Common mistakes

1. `Promise.all(docs.map(process))`: no concurrency limit, so the embedding API returns 429 (rate limited) for most of them.
2. Resolving `drain` when the waiting list is empty but jobs are still running.
3. Letting one rejected promise reject `drain`, or worse, leaving an unhandled rejection that crashes Node.
4. Retrying forever, or retrying with no wait, which hammers a dependency that is already down.
5. Idempotency by `id`, so a re-upload under another name is embedded again and an edited file with the same name is skipped.
6. Marking content as "done" before processing succeeds, so a failed doc can never be retried.
7. Real `setTimeout` waits in tests, making them slow and flaky. Inject the sleep.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| all processed, FIFO, drain | Basic pool and completion. |
| peak concurrency is 2 | The limit is respected. |
| next starts when a slot frees | The pump runs on every completion. |
| drain when idle, reuse | The idle transition works more than once. |
| concurrency 0 | Validation. |
| flaky then success, sleep 100 | Retry plus the default backoff. |
| DLQ after 3 attempts, last error, sleeps 100 and 200 | Exact retry semantics. |
| custom backoff and maxAttempts | Options are used. |
| failing doc doesn't block | Isolation of failures. |
| retryDeadLetters | Recovery after a fix. |
| maxAttempts 0 | Validation. |
| same content, different id → duplicate | Content-based idempotency. |
| already succeeded → duplicate; edited → queued | `done` set and new versions. |
| DLQ content can come back | `active` is cleared on failure. |
| injected hash | The dependency is used. |
| progress snapshot | Counts and the `total` invariant. |
| onProgress and unsubscribe | Events fire on changes and stop when asked. |

## How to test

```bash
cd practice/ai
npm test -- 087
npx vitest 087                  # watch mode
npx vitest run 087 -t "L2"      # one level
npm run test:solution -- 087
```

## Follow-up questions to expect

- **"What happens if the process crashes halfway?"** Everything in memory is lost. Move the queue to durable storage (SQS, Redis with BullMQ, Postgres with `SELECT ... FOR UPDATE SKIP LOCKED`, or a workflow engine like Temporal). Workers take a lease on a job and the job comes back if the lease expires. That makes delivery at-least-once, which is why idempotency matters.
- **"How do you respect the embedding API's rate limit, not just concurrency?"** Add a token bucket for requests per minute and tokens per minute in front of `process`, and back off when you get a 429, using the `Retry-After` header if present.
- **"Which errors should not be retried?"** Permanent ones: a corrupt PDF, a document over the size limit, a 400 from the API. Retrying wastes time. Classify errors and send permanent ones straight to the DLQ.
- **"How would you batch?"** Embedding APIs accept many inputs per request. Collect chunks from several docs into one request up to the batch limit. It's usually much cheaper and faster than one call per chunk.
- **"How do you handle a document that changes?"** The new content has a new hash, so it's processed. Then delete the old version's chunks from the vector store, keyed by document id, so search doesn't return both.
