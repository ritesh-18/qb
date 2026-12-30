# 072 · Streaming Token Buffer with Backpressure: Solution and analysis

## Why interviewers ask this

- **Streaming is the default for LLM products.** ChatGPT, Claude and most copilots stream tokens over Server-Sent Events or WebSockets. Between the model's stream and the client socket there is always a buffer, whether you wrote it or a framework did.
- **It tests async fundamentals that many engineers only half know:** promises that stay pending on purpose, the async iterator protocol (`next` and `return`), and how `for await` calls `return()` when you `break`.
- **It tests production thinking.** Two things go wrong in real systems. A slow client makes the server buffer the whole answer in memory. A user closes the tab and the server keeps reading, and paying for, tokens nobody will see. Backpressure fixes the first. Cancel propagation fixes the second.

**What they expect from a 2-year AI engineer:** a correct single-consumer queue with pending promises (L1), a clear explanation of backpressure as "the producer awaits push" (L2), and cancel and error handling that doesn't leak promises or keep the upstream request alive (L3). Mention that Node streams and the Web Streams API (`ReadableStream` with `highWaterMark` and `cancel`) solve the same problem, and that you'd use them in production.

## The key idea

A stream buffer is a queue with two kinds of waiters.

```
producer ── push(x) ──▶ [ buffer (≤ highWaterMark) ] ── next() ──▶ consumer
   ▲                                                                 │
   │ waits here when the buffer is full                              │
   └───────────────── cancel(): abort signal, reject pushes ◀────────┘
```

- **Consumer waits** when the buffer is empty: `next()` returns a promise we resolve later, on the next `push`.
- **Producer waits** when the buffer is full: `push()` returns a promise we resolve later, when the consumer pulls.

Backpressure is nothing more than the second rule. A producer that writes `await push(tok)` automatically slows down to the consumer's speed. Memory use is bounded by `highWaterMark` plus the items held by waiting pushes (one per waiting producer, usually one).

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Queue + async iterator | Hand items straight to a waiting consumer; otherwise buffer. One consumer only. |
| L2 | `highWaterMark` | `push` returns a pending promise when full; waiting pushes are moved into the buffer FIFO on each pull. |
| L3 | `cancel`, `fail` | Cancel clears everything, rejects waiting pushes, aborts the producer's signal. Fail delivers buffered items first, then the error once. |

### Why push still accepts the item when the buffer is full
Two choices exist: reject the push, or accept it and delay the promise. Rejecting forces every producer to write retry logic. Accepting and delaying keeps the producer code a plain loop. The cost is that each waiting push holds one item outside the buffer. Since a producer normally awaits its push, there's only ever one such item.

### Why one consumer
With two consumers, which one gets each token? Usually you want both to see every token, which is a `tee` (question 073), not a shared queue. Throwing on the second iterator turns a silent bug into a loud one.

### Why errors come after buffered items
A user who saw "The answer is" before an upstream 502 should still see those words, then an error marker. Throwing immediately would drop tokens that were already produced and paid for.

### Why cancel must reach the producer
The producer is usually an HTTP request to the model provider. If you stop reading but don't abort that request, the provider keeps generating and you keep paying for output tokens. `AbortSignal` is the standard way to pass "stop" down: `fetch`, the OpenAI and Anthropic SDKs all accept one.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core:

```ts
push(item: T): Promise<void> {
  if (this._state === 'cancelled') return Promise.reject(new CancelledError(...));
  if (this._state !== 'open') return Promise.reject(new Error('stream already ended'));
  this.pushed++;
  const waiter = this.pullWaiters.shift();
  if (waiter) { this.pulled++; waiter.resolve({ value: item, done: false }); return Promise.resolve(); }
  if (this.buf.length < this.hwm && this.pushWaiters.length === 0) {
    this.buf.push(item);
    return Promise.resolve();
  }
  this.pauses++;
  return new Promise((resolve, reject) => this.pushWaiters.push({ item, resolve, reject }));
}

private next(): Promise<IteratorResult<T>> {
  if (this.buf.length > 0) {
    const value = this.buf.shift() as T;
    this.pulled++;
    this.refill();                     // let one waiting producer continue
    return Promise.resolve({ value, done: false });
  }
  if (this._state === 'open') return new Promise((res, rej) => this.pullWaiters.push({ resolve: res, reject: rej }));
  return this.finish();                // done, or the stored error (once)
}

cancel(reason = 'cancelled'): void {
  if (this._state === 'cancelled') return;
  const wasOpen = this._state === 'open';
  this._state = 'cancelled';
  this.buf = [];
  for (const w of this.pushWaiters.splice(0)) w.reject(new CancelledError(reason));
  for (const w of this.pullWaiters.splice(0)) w.resolve({ value: undefined, done: true });
  if (wasOpen) { this.controller.abort(reason); this.onCancel?.(reason); }
}
```

The `&& this.pushWaiters.length === 0` check in `push` matters: without it, a new push could jump ahead of an older waiting push when space opens up, and tokens would arrive out of order.

## Complexity

- `push`, `end`, `fail`: O(1) amortised. (`Array.shift` is O(n) in theory; with small buffers it doesn't matter. A ring buffer or linked list makes it O(1) for large ones.)
- `next`: O(1) plus the refill, which moves at most one waiting push per pull in the normal case.
- `cancel`: O(w) where w is the number of waiters.
- Memory: O(highWaterMark + waiting pushes).

## Common mistakes

1. **No backpressure at all.** An unbounded array works in tests and then holds a 50,000-token answer per slow client in production.
2. **Forgetting `return()` on the iterator.** Then `break` in `for await` does nothing, and the producer runs to the end.
3. **Cancelling without aborting upstream.** The UI stops but the model keeps generating and billing.
4. **Leaving promises pending forever.** A waiting push that's never rejected on cancel keeps the producer's closure (and its HTTP connection) alive.
5. **Throwing the error before delivering buffered items**, or throwing it on every later `next()` call instead of once.
6. **Breaking FIFO order** by letting a new push skip past older waiting pushes.
7. **Calling `onCancel` after a normal finish.** A consumer that stops after the last item isn't a cancellation, and your metrics will show false "user abandoned" events.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| yields in order, then ends | Basic queue and iterator protocol. |
| waiting consumer receives later items | The direct hand-off path to a pending `next()`. |
| fromProducer ends on resolve | Producer wiring and state. |
| push after end, one consumer | Misuse fails loudly. |
| push waits when full, resumes after pull | Backpressure is a pending promise, and `paused` reflects it. |
| never more than highWaterMark, order kept | Bounded memory with a slow consumer over 50 items. |
| fast consumer never pauses | `pauses` counts only real waits. |
| waiting pushes delivered after end | `end()` doesn't drop accepted items. |
| break cancels and aborts the signal | Cancel propagation through `return()`. |
| waiting push rejects with CancelledError | No promise leaks on cancel. |
| error after buffered items | Partial answers survive an upstream failure. |
| cancel after finish skips onCancel | Only real cancellations propagate. |

## How to test

```bash
cd practice/ai
npm test -- 072
npx vitest 072                  # watch mode
npx vitest run 072 -t "L2"      # one level
npm run test:solution -- 072
```

## Follow-up questions to expect

- **"How does this connect to an HTTP response?"** With SSE in Node, `res.write()` returns `false` when the socket's buffer is full. Wait for the `'drain'` event before pulling the next token. That's the same backpressure, one layer down. Listen for `req.on('close')` to call `cancel()`.
- **"How would you use Web Streams instead?"** `new ReadableStream({ pull, cancel }, { highWaterMark })`. `pull` is called only when the queue has room, and `cancel` is called when the reader cancels. Our class is a hand-written version of that contract.
- **"What if many clients watch the same generation?"** Produce once and fan out with a tee or a pub/sub channel. Each client gets its own bounded buffer. A very slow client should be dropped instead of slowing down everyone.
- **"Should you abort the model call when the user leaves?"** Usually yes, to save output tokens. Some products keep generating so the full answer is saved to history. Make it a deliberate choice and log it.
- **"How would you test this without flaky timing?"** Control time and order. Use `flush()` to let microtasks run, fake timers for delays, and assertions on state (`paused`, `buffered`) instead of on wall-clock time.
