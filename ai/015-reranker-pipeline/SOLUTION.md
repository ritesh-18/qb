# 015 · Re-ranking Pipeline: Solution and analysis

## Why interviewers ask this

- **Two-stage retrieval is standard.** First a cheap retriever (BM25, vectors, or both) finds 50 to 200 candidates. Then a **cross-encoder** reranker reads the query and each candidate together and scores how well they match. Cross-encoders are much more accurate than comparing two separate embeddings, but they're slower and usually a paid API (Cohere Rerank, Voyage, Jina) or a GPU model you host. Teams add a reranker to improve answer quality, then discover the latency and reliability costs.
- **It's an async-engineering question disguised as an AI question.** Batching, a concurrency limit, caching, timeouts and graceful fallback are the same skills you need for any LLM API call. Interviewers use this problem to see if you can write a worker pool without race conditions.
- **It tests product judgement:** when the reranker is slow, is it better to fail the request or answer with slightly worse ordering? For most RAG apps, worse ordering is much better than an error page.

**What they expect from a 2-year AI engineer:** the basic sort with a stable tie-break and input checks (L1), a correct bounded-concurrency worker pool (L2), and the reliability layer: cache, timeout, fallback, and the subtle point that finished work should survive a timeout (L3).

## The key idea

```
candidates ──► cache lookup ──► uncached unique texts ──► batches of maxBatch
                     │                                          │
                     │                     ┌── worker 1 ──► scorer(batch 1) ──┐
                     │                     ├── worker 2 ──► scorer(batch 2) ──┼──► cache.set(...) as each lands
                     │                     └── ...  (at most `concurrency`) ──┘
                     ▼
             scores for every candidate (all from the cache now) ──► stable sort ──► topN
```

Bounded concurrency with a shared queue index: start `min(concurrency, batches)` workers. Each worker takes the next batch, awaits it, and loops. JavaScript runs one piece of code at a time, so `next++` between awaits is safe without locks.

The timeout is a race between the real work and a timer:

```
Promise.race([ rerank(...), timer(timeoutMs) ])
   rerank wins  → reranked items, fallback: false
   timer wins   → original order, score: null, fallback: true, reason: 'timeout'
   rerank fails → original order, fallback: true, reason: 'error'
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Rerank with a scorer | Check the scorer's output length. Stable sort so ties keep retrieval order. |
| L2 | Batching + concurrency | Shared-index worker pool. Stop scheduling after the first failure. |
| L3 | Cache + timeout fallback | Cache per `(query, text)`, written per batch. Fallback returns the retriever's order. |

**Why check the scorer's output length?** A scorer that silently drops one score shifts every score after it to the wrong document. That's a quiet quality bug that no exception would reveal. Failing loudly is the right call.

**Why does the fallback use the original order?** The candidates already come ranked by the first-stage retriever. That order is a sensible answer, so the user still gets a response. Returning `score: null` tells the caller that no reranking happened, so it can log it and skip any score threshold.

**Why cache by text and not by id?** The score depends on what the reranker actually read. If a document is re-chunked or edited, the same id can have new text, and an id-keyed cache would serve a stale score. Keying by text (in production, a hash of it) avoids that.

**Why does `rerankWithFallback` keep scoring after the timeout?** JavaScript can't cancel a promise. The batches that were in flight still finish, and because each batch writes to the cache when it lands, the next request benefits. In production you'd also pass an `AbortSignal` to the HTTP call to stop paying for work nobody will use.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The worker pool:

```ts
let next = 0;
let failed = false;
const worker = async () => {
  while (!failed && next < batches.length) {
    const batch = batches[next++]!;
    try {
      const scores = await this.scorer(query, batch);
      if (scores.length !== batch.length) throw new Error('... (length mismatch)');
      batch.forEach((t, i) => this.cache.set(key(t), scores[i]!));   // cache as each batch lands
    } catch (err) {
      failed = true;                                                  // stop starting new batches
      throw err;
    }
  }
};
await Promise.all(Array.from({ length: Math.min(this.concurrency, batches.length) }, worker));
```

The fallback wrapper:

```ts
const result = await Promise.race([this.rerank(query, candidates, topN), timeout]);
if (result === TIMEOUT) return fallback('timeout');
return { items: result, fallback: false };
// catch → fallback('error'); finally → clearTimeout(timer)
```

## Complexity

Let `n` be the number of candidates, `u` the uncached unique texts and `B = maxBatch`.

- **Scorer calls:** ⌈u / B⌉. Wall time is about ⌈u / (B × concurrency)⌉ × the latency of one call.
- **CPU:** O(n) for cache lookups and O(n log n) for the sort.
- **Space:** O(n) per request, plus the cache. In production, bound the cache (LRU, TTL) because it grows with every query.

## Common mistakes

1. `Promise.all(batches.map(scorer))` with no limit. It works in tests and gets rate-limited (HTTP 429) in production.
2. Splitting into `concurrency` groups and running them one after another with `await` inside a `for` loop, which gives no parallelism at all.
3. Not checking that the scorer returned one score per text.
4. An unstable sort or a random tie-break, so the same request returns a different order each time.
5. Caching only after **all** batches succeed, so a timeout throws away paid-for work.
6. Forgetting `clearTimeout`, which leaks timers and can keep a Node process alive.
7. Letting the fallback path throw, which turns a quality problem into an outage.
8. Caching by document id, which serves stale scores after the text changes.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| sorts by score with score attached | Core behaviour. |
| scorer gets query and texts | The contract with the scorer. |
| ties keep order, topN | Stable sort and truncation. |
| empty input | No wasted API call. |
| wrong number of scores | Loud failure on a broken scorer. |
| bad topN | Validation with a specific error. |
| batches of maxBatch (`[3, 3, 1]`) | Correct, ordered batching. |
| never more than `concurrency` | The limit holds. |
| runs in parallel up to the limit | It really is concurrent (all four finish within 10 ms). |
| stops after a failure | No new work after an error. |
| constructor validation | Bad options fail early. |
| cache per (query, text) | Only uncached texts are sent, and the stats are right. |
| duplicate texts scored once | In-request dedupe. |
| fully cached → no call | The cheapest path works. |
| fast enough → no fallback | The timeout doesn't fire early. |
| timeout → original order, null scores | The fallback shape. |
| scorer error → fallback | Errors are absorbed. |
| finished batches survive a timeout | Per-batch caching. |

## How to test

```bash
cd practice/ai
npm test -- 015
npx vitest 015                  # watch mode
npx vitest run 015 -t "L2"      # one level
npm run test:solution -- 015
```

## Follow-up questions to expect

- **"How do you pick the timeout?"** From your latency budget. If the whole request must finish in 2 seconds and retrieval plus generation take 1.5, the reranker gets what's left. Look at the reranker's p95 or p99 latency in production, and alert when the fallback rate rises.
- **"How do you cancel work after a timeout?"** Pass an `AbortSignal` to the scorer and abort it in the timeout branch. `fetch` supports this. It stops the network call and, with some providers, stops the billing.
- **"Should the cache be shared between servers?"** For high traffic, yes: Redis with a TTL, keyed by a hash of `(model, query, text)`. Include the reranker model name in the key, or a model upgrade will serve old scores.
- **"How many candidates should you rerank?"** It's a cost/latency vs recall trade-off. Common values are 20 to 100. Measure recall@k on an evaluation set at a few sizes and pick the knee of the curve.
- **"What if the scorer is rate limited (HTTP 429)?"** Retry with exponential backoff and jitter, respecting the `Retry-After` header, but only within the timeout. Combine that with a circuit breaker so you go straight to the fallback while the provider is down.
- **"How else can you reduce reranking cost?"** Truncate each text to the reranker's useful length, dedupe near-identical chunks first, and skip reranking when the first-stage scores already show a clear winner.
