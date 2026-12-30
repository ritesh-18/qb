# 105 · Bounded Buffer (Producer/Consumer)

**Topic:** concurrency, backpressure, queues · **Asked at:** Amazon, Microsoft, Uber, Swiggy, Zomato, and in nearly every "classic concurrency problems" round

Build the bounded buffer that sits between fast producers and slow consumers: producers wait when it's full, consumers wait when it's empty, and nothing is ever lost or delivered twice. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 105                  # your code
npm run test:solution -- 105     # the reference solution
```

---

## L1 · put and take that wait

```ts
const buf = new BoundedBuffer<Job>(100);
// producer
await buf.put(job);              // waits while the buffer holds 100 items
// consumer
const next = await buf.take();   // waits while the buffer is empty
```

- `new BoundedBuffer<T>(capacity)`. Throw a `RangeError` if `capacity` isn't an integer of at least 1. Expose `capacity` and `size` (items in the buffer now).
- `put(item): Promise<void>`:
  - If a consumer is waiting, hand the item straight to it (the buffer stays empty).
  - Otherwise, if there's room, add it to the buffer and resolve.
  - Otherwise wait until there's room.
- `take(): Promise<T>`:
  - If the buffer has items, remove the oldest and resolve with it. If a producer was waiting for room, its item now enters the buffer and its `put` resolves.
  - Otherwise wait for the next item.
- **FIFO**: items come out in the order they were accepted. Waiting producers are admitted in the order they called `put`, and waiting consumers are served in the order they called `take`.

## L2 · Many producers and consumers, close with drain

- With several producers and consumers running at once, **every accepted item is taken exactly once**: none lost, none duplicated.
- `close()` stops new input. Calling it again does nothing.
  - `put` after close rejects with `BufferClosedError`.
  - Producers still **waiting** at close reject with `BufferClosedError`. Their items were never accepted.
  - Items already in the buffer can still be taken (**drain**). Once the buffer is closed and empty, `take()` rejects with `BufferClosedError`.
  - Consumers waiting at close (the buffer must be empty then) reject with `BufferClosedError`.
- `closed` getter.
- `[Symbol.asyncIterator]()`: `for await (const item of buf)` takes items until the buffer is closed and drained, then ends normally.

## L3 · Backpressure stats, cancellation, priority

- `stats()` returns:

  | Field | Meaning |
  | --- | --- |
  | `puts` | items accepted (into the buffer, or handed straight to a consumer) |
  | `takes` | items handed to consumers |
  | `blockedPuts` | calls to `put` that had to wait |
  | `blockedTakes` | calls to `take` that had to wait |
  | `highWaterMark` | the largest `size` the buffer has reached |
  | `pendingPuts` | producers waiting right now |
  | `pendingTakes` | consumers waiting right now |

- **Cancellation:** `put(item, { signal })` and `take({ signal })` take an `AbortSignal`. This is how callers add timeouts (for example `AbortSignal.timeout(500)`; the tests use an `AbortController` with fake timers).
  - If the signal fires while waiting, reject with `AbortedError` (its `cause` is `signal.reason`) and leave the wait queue. An aborted `put` must **not** add its item. An aborted `take` must **not** consume one.
  - If the signal is already aborted when you call, reject at once with `AbortedError` and change nothing. (For `put` on a closed buffer, `BufferClosedError` takes precedence.)
- **Priority:** `put(item, { priority })` (default `0`). `take` returns the item with the **highest** priority in the buffer, and the oldest among equal priorities. Priority only orders items that are **in** the buffer. A waiting producer still enters in FIFO order when a slot opens.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
