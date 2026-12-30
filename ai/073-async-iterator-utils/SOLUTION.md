# 073 · Async Iterator Utilities for Streams: Solution and analysis

## Why interviewers ask this

- **Every LLM SDK speaks async iterables.** `for await (const chunk of stream)` is how the OpenAI, Anthropic and Vercel AI SDKs hand you tokens. Product features are built by composing those streams: strip empty chunks, stop after a limit, merge parallel tool outputs, log a stream while also sending it to the UI.
- **It tests whether you understand the protocol, not just the syntax.** `for await` calls `next()` until `done`, and calls `return()` when you `break`, `return` or throw inside the loop. Resource cleanup (closing the HTTP connection) hangs off that `return()`.
- **It tests concurrency with promises:** `Promise.race`, avoiding unhandled rejections, and buffering for consumers that move at different speeds.

**What they expect from a 2-year AI engineer:** lazy operators with correct early close (L1), a working `merge` and `tee` and an explanation of their memory trade-offs (L2), and timeouts and abort that clean up after themselves (L3). Name the real tools: RxJS, the `ix` library, Node's `stream.Readable` helpers, and `ReadableStream.tee()` on the web.

## The key idea

An async iterator is a **pull** protocol. Nothing happens until somebody calls `next()`. Every operator is a small loop that pulls from upstream only when downstream pulls from it.

```
consumer.next() → take.next() → filter.next() → map.next() → source.next()
                                     (may pull several times)
break  →  take.return() → filter.return() → map.return() → source.return()
```

Async generators give you most of this for free: a `for await` inside a generator closes its source when the generator is closed. The hard parts are the ones where you hold several promises at once: `merge`, `tee`, timeouts and abort.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | map, filter, take, toArray | Async generators with `for await`. `take` returns from inside the loop so the source is closed; validate `n` eagerly. |
| L2 | merge, tee | `merge` races one pending `next()` per source. `tee` shares one in-flight read and keeps a queue per branch. |
| L3 | timeout, abort | Race `next()` against a timer or an abort promise. Clear timers, swallow losing rejections, close the source. |

### Why `take` validates eagerly
A generator function's body doesn't run until the first `next()`. If `take` were `async function*` directly, `take(src, -1)` would return a generator and only fail later, far from the bug. Wrapping the generator in a plain function lets you throw at the call site.

### Why `merge` pulls the next item before yielding
After an item arrives from source `i`, we start that source's next pull before handing the item on. That keeps every source busy while the consumer works, so the merged stream is as fast as the fastest source. The cost is at most one item of read-ahead per source.

### `tee` and memory
`tee` must buffer items the slow branch hasn't read yet. If one branch never reads, the buffer grows without limit. Production `tee` implementations (the Web Streams one included) have this same property. The fix is either a bounded buffer with backpressure (question 072) or dropping slow consumers.

### Timeouts on a stream are per chunk
A total timeout would kill a long but healthy answer. What you want to detect is a **stall**: the provider stopped sending. So the timer restarts for each chunk. It also stops while the consumer is busy, so a slow consumer can't cause a false timeout.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The interesting parts:

```ts
export function take<T>(src: AsyncIterable<T>, n: number): AsyncGenerator<T> {
  if (!Number.isInteger(n) || n < 0) throw new RangeError('n must be a non-negative integer');
  return (async function* () {
    if (n === 0) return;
    let count = 0;
    for await (const item of src) {
      yield item;
      if (++count >= n) return; // calls src.return()
    }
  })();
}

export async function* merge<T>(...sources: AsyncIterable<T>[]): AsyncGenerator<T> {
  const its = sources.map((s) => s[Symbol.asyncIterator]());
  const pending = new Map<number, Promise<{ i: number; r: IteratorResult<T> }>>();
  const finished = new Set<number>();
  const pull = (i: number) => {
    const p = its[i]!.next().then((r) => ({ i, r }));
    p.catch(() => {});            // losers of the race must not crash the process
    pending.set(i, p);
  };
  its.forEach((_, i) => pull(i));
  try {
    while (pending.size > 0) {
      const { i, r } = await Promise.race(pending.values());
      pending.delete(i);
      if (r.done) { finished.add(i); continue; }
      pull(i);
      yield r.value;
    }
  } finally {
    its.forEach((it, i) => { if (!finished.has(i)) closeQuietly(it); });
  }
}
```

`withTimeout` creates a timer for each `next()`, races them, and always clears the timer in a `finally`:

```ts
const next = it.next();
next.catch(() => {});
try { r = await Promise.race([next, timeout]); } finally { clearTimeout(timer); }
```

`closeQuietly` calls `return()` without awaiting it. If the source is an async generator stuck in an `await`, its `return()` only runs after that await finishes, so awaiting it could hang the caller forever.

## Complexity

- map, filter, take: O(1) extra per item.
- merge: O(k) per item for `Promise.race` over k sources. Fine for a handful of sources. A queue fed by each source's callbacks makes it O(1).
- tee: O(n) per item to copy it into n queues. Memory O(gap between fastest and slowest branch).
- withTimeout, withAbort: O(1) per item, one timer or listener at a time.

## Common mistakes

1. **Pulling one item too many in `take`.** Checking the count before the next `for await` iteration means the loop has already pulled item n + 1, and maybe paid for it.
2. **Not closing the source.** Using `break` in a manual `while` loop over `it.next()` doesn't call `return()`. Only `for await` does that automatically.
3. **Unhandled rejections in `merge` and timeouts.** The promise that lost the race can still reject later. Without a `.catch(() => {})` Node prints a warning or, with strict settings, crashes.
4. **Never clearing timers.** A leaked `setTimeout` per chunk keeps the process alive and fires stale errors.
5. **Awaiting `return()` on a stuck generator.** It waits for the generator's current `await` to finish, which may be never.
6. **`tee` that pulls the source once per branch.** That doubles the work and, for an LLM stream, the source can't be read twice anyway.
7. **Using one timeout for the whole stream** and killing long, healthy answers.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| map with index, async fn | Basic transform. |
| filter with async predicate | Predicates can be async (for example a moderation check). |
| take stops pulling and closes the source | Exactly n pulls, then `return()`. |
| take(0) and short sources | Edge cases. |
| take validates eagerly | RangeError at the call site. |
| operators compose lazily | Only 4 pulls are needed to find two multiples of 4 in `n * 2`. |
| merge in arrival order | Race-based merge with fake timers. |
| merge failure closes others | Error propagation and cleanup. |
| tee: every branch, one pull per item | Shared reads. |
| tee closes source only when all branches stop | Reference counting. |
| per-chunk timeout | Many slow-but-in-time chunks pass. |
| TimeoutError and source closed | Stall detection with cleanup. |
| abort rejects pending next | Abort doesn't wait for the source. |
| already-aborted signal | No pull at all. |

## How to test

```bash
cd practice/ai
npm test -- 073
npx vitest 073                  # watch mode
npx vitest run 073 -t "L2"      # one level
npm run test:solution -- 073
```

## Follow-up questions to expect

- **"Where would you use merge in an AI app?"** Running several tool calls or several retrieval queries in parallel and showing results as each one finishes. Also streaming progress events from many agents into one UI channel.
- **"Where would you use tee?"** Send tokens to the client and, at the same time, to a logger, a moderation check or a cache writer. Say that a stuck logger must not make memory grow, so bound the buffer.
- **"How is this different from RxJS?"** RxJS observables are push-based: the producer decides the pace. Async iterables are pull-based: the consumer decides the pace, which gives you backpressure for free.
- **"How do you pick a timeout value?"** From time-to-first-token and inter-token latency metrics (question 075). For example, set the first-chunk timeout well above p99 time-to-first-token, and a shorter one for later chunks.
- **"What happens to the upstream HTTP request on abort?"** Closing the iterator should abort the fetch. In practice you pass the same `AbortSignal` to the SDK call so the connection is closed and the provider stops generating.
