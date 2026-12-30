# 091 · Streaming Response Cache: Solution and analysis

## Why interviewers ask this

- **Most LLM output is streamed, and most caches don't understand streams.** A normal cache stores a finished value. With streaming, the "value" arrives over several seconds, and you want to serve it to the first user while it arrives, store it, and replay it with the same streaming feel later.
- **Duplicate concurrent requests are real.** A popular question on a help page, a retry from an impatient client, or a dashboard that loads the same summary in five widgets. Without sharing, each one is a separate paid LLM call. This pattern is called request coalescing or "single flight", and CDNs and HTTP caches do it for the same reason.
- **It tests async iteration properly.** Several readers at different speeds over one producer, early `break`, errors in the middle, and no leaked promises. These are the details that make streaming code hard.

**What they expect from a 2-year AI engineer:** record and replay (L1), one upstream with a buffer and per-reader positions (L2), and correct failure semantics plus expiry (L3). They'll also ask when caching LLM output is appropriate at all.

## The key idea

**Separate the producer from the readers.** One `pump` reads the upstream and appends to a shared buffer. Each reader is a small generator with its own index into that buffer. When it catches up, it waits for the next wake-up.

```
source ──▶ pump ──▶ chunks: [ "Hel", "lo", " wor", ... ]   state: live | done | error
                         ▲          ▲
               reader A: i=3    reader B: i=1   (joined late, catches up from the buffer)
```

Because the buffer holds every chunk, a late reader, a slow reader and a replay from cache are all the same code: read from position 0 until the state is `done`.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Record and replay | Entries keyed by `key(prompt)`. A completed entry replays its chunk list. |
| L2 | Shared live stream | A pump independent of readers. Per-reader index. Waiters woken on every chunk and at the end. |
| L3 | Failure and TTL | Remove failed entries, rethrow the same error to every reader. TTL counted from completion, never for live streams. |

### Why the pump keeps running when readers leave
Once the request is sent, most of the cost is already committed. Finishing it fills the cache, so the next request is free. The other choice, cancelling when the last reader leaves, saves tokens for long answers nobody reads. Both are defensible. Pick one and say why. Here, finishing is simpler and makes the cache more useful.

### Why never cache a partial stream
A stream that died half-way is a truncated answer. Replaying it later would give every future user a broken answer, with no error to warn them. Removing the entry means the next request tries again.

### Why TTL starts at completion
If TTL started when the stream began, a long generation could expire before it finished, and readers joining mid-stream would start a second upstream call. Live entries never expire. The clock starts when the answer is complete.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core:

```ts
private async pump(k: string, prompt: string, entry: Entry) {
  try {
    for await (const chunk of this.source(prompt)) { entry.chunks.push(chunk); this.wake(entry); }
    entry.state = 'done';
    entry.doneAt = this.now();
  } catch (e) {
    entry.state = 'error';
    entry.error = e;
    this.counters.failures++;
    if (this.entries.get(k) === entry) this.entries.delete(k); // never cache partial answers
  }
  this.wake(entry);
}

private async *read(entry: Entry): AsyncGenerator<string> {
  let i = 0;
  for (;;) {
    while (i < entry.chunks.length) yield entry.chunks[i++]!;
    if (entry.state === 'done') return;
    if (entry.state === 'error') throw entry.error;
    await new Promise<void>((r) => entry.waiters.push(r));
  }
}
```

The check `this.entries.get(k) === entry` matters: after `clear()` or an expiry, a new entry may already exist for the same key, and an old failing stream must not delete it.

## Complexity

- `stream()`: O(1) lookup.
- Per chunk: O(1) to append plus O(r) to wake `r` waiting readers. Each reader yields each chunk once, so total work is O(chunks × readers).
- Space: O(total chunk size) per cached entry, and the cache has no size limit here. In production add an LRU limit by entries or bytes.

## Common mistakes

1. Teeing the upstream iterator directly to readers, so a late reader misses the beginning.
2. Letting the first reader "own" the upstream, so when it breaks, `for await` calls `return()` on the source and everyone else's stream stops.
3. Caching a stream that failed half-way, so future users get a truncated answer with no error.
4. Starting a second upstream call for a request that arrives while the first is still streaming (no coalescing).
5. Applying TTL from the start time, so long generations expire while they're still running.
6. Readers that poll in a loop with `setTimeout` instead of waiting on a promise, which wastes CPU and adds latency.
7. Using the raw prompt as the key when the real request also depends on the model, temperature, system prompt and tools. Two different requests then share one answer.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| passes chunks through | A miss behaves like the source. |
| replay without calling the source, stats | Recording and replay. |
| separate keys, custom key function | Keys are respected and configurable. |
| empty stream cached | Edge case: zero chunks is a valid answer. |
| two concurrent readers, one upstream | Coalescing. |
| late joiner gets backlog then live chunks | Per-reader position over a shared buffer. |
| early quitter doesn't stop others; result cached | The pump is independent of readers. |
| pump finishes even with no readers left | The design decision is tested. |
| failure mid-stream reaches every reader | Same chunks, same error, one failure counted. |
| failed stream not cached | Next request retries. |
| synchronous throw from source | Both failure paths handled. |
| TTL boundary from completion | Exact expiry rule. |
| live stream never expires | No duplicate upstream for long generations. |
| size and clear | Housekeeping. |

## How to test

```bash
cd practice/ai
npm test -- 091
npx vitest 091                  # watch mode
npx vitest run 091 -t "L2"      # one level
npm run test:solution -- 091
```

## Follow-up questions to expect

- **"When should you cache LLM responses at all?"** When the same input should give the same answer and freshness doesn't matter much: FAQ answers, document summaries, classification, evaluation runs. Not for personalised chat, or where the variety from `temperature > 0` is the point. The key must include everything that affects the output: model, parameters, system prompt, tools and the full message list.
- **"How would this work across many servers?"** Store completed entries in Redis or object storage. For coalescing across servers, take a short lock per key (Redis `SET NX` with an expiry). The lock holder streams from the model and publishes chunks (Redis Streams or pub/sub). Others subscribe and read the backlog first. That's the same design as here, distributed.
- **"Should a replay stream at the original speed?"** Usually no: send cached chunks as fast as the client reads them. Some products add a small delay so cached and live answers feel the same, but that's a UX choice.
- **"What about semantic caching?"** Matching by embedding similarity ("What is RAG?" vs "Explain RAG") increases hit rates but can return a wrong answer for a question that is similar yet different. Use a high threshold, only for safe domains, and log hits for review.
- **"How is this different from provider prompt caching?"** Provider prompt caching (Anthropic and OpenAI both offer it) reuses the processed *input* prefix to cut cost and latency, but the model still generates a new output. This cache reuses the *output*, so there's no model call at all.
