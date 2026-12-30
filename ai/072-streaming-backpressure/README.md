# 072 · Streaming Token Buffer with Backpressure

**Topic:** streaming, async iterators · **Why it matters:** every chat UI streams tokens from an LLM to a client. If the client is slower than the model, or the user closes the tab, your server must not buffer forever or keep paying for tokens nobody will read.

Build a `StreamBuffer<T>` that sits between a **producer** (the LLM stream) and a **consumer** (the code that forwards tokens to the browser). Write your code in `src/index.ts`.

```bash
npm test -- 072
npm run test:solution -- 072
```

---

## L1 · Async iterator from a producer

```ts
const s = StreamBuffer.fromProducer<string>(async (push) => {
  for (const tok of ['The', ' sky', ' is', ' blue']) await push(tok);
});
for await (const tok of s) process.stdout.write(tok); // The sky is blue
```

- `new StreamBuffer<T>(opts?)` creates an open stream. `state` is `'open' | 'ended' | 'failed' | 'cancelled'`.
- `push(item): Promise<void>` adds an item. If a consumer is already waiting, it gets the item directly.
- `end()` marks the end. The consumer receives every item already pushed, then finishes. Calling `end()` on a stream that isn't open does nothing.
- `push` on an ended stream returns a **rejected** promise whose message contains `"ended"`.
- The stream is an `AsyncIterable<T>`. It has **one** consumer: a second call to `[Symbol.asyncIterator]()` throws an `Error` whose message contains `"consumer"`.
- `StreamBuffer.fromProducer(produce, opts?)` creates a stream, calls `produce(push, signal)`, and calls `end()` when the returned promise resolves. (L3 adds what happens when it rejects.)

## L2 · Bounded buffer: pause and resume

- `opts.highWaterMark` (default `Infinity`) is the most items the buffer may hold. It must be an integer ≥ 1, otherwise the constructor throws a `RangeError`.
- When the buffer is full, `push` still accepts the item but its promise **stays pending** until the consumer pulls and there is room. That pending promise is the backpressure signal: a producer that does `await push(x)` pauses by itself.
- Waiting pushes are moved into the buffer in FIFO order, so the order of items never changes.
- `paused` is `true` while at least one push is waiting.
- `stats()` returns `{ pushed, pulled, pauses, buffered }`: items accepted, items handed to the consumer, how many pushes had to wait, and the current buffer length (waiting pushes are not counted in `buffered`).
- After `end()`, pushes that were already waiting are still delivered.

## L3 · Cancellation and errors mid-stream

- `cancel(reason?)`: the consumer gives up. The state becomes `'cancelled'`, the buffer is cleared, waiting pushes **reject with `CancelledError`**, a waiting consumer gets `{ done: true }`, and any later `push` rejects with `CancelledError`.
- If the stream was still `open`, cancel also **propagates upstream**: it aborts `signal` (an `AbortSignal` that `fromProducer` passes to the producer) and calls `opts.onCancel(reason)` once. Cancelling a stream that had already ended or failed does neither.
- Breaking out of a `for await` loop (the iterator's `return()`) cancels an open stream.
- `fail(err)`: the producer hit an error. The consumer first receives every item already pushed, then its next `next()` rejects with `err`. `fromProducer` calls `fail` when the producer's promise rejects, unless the stream was already cancelled.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
