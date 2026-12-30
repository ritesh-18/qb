# 105 · Bounded Buffer (Producer/Consumer): Solution and analysis

## Why interviewers ask this

- **It's the classic concurrency problem**, and the shape of most backend pipelines: a web server and a worker pool, a Kafka consumer and a database writer, a log shipper, an upload service that resizes images. Something produces work faster than something else can handle it, and there's a buffer in between.
- **"Bounded" is the important word.** An unbounded queue hides overload until the process runs out of memory. A bounded one pushes back on producers (**backpressure**), which is how healthy systems stay healthy under load. Interviewers want to hear you say this.
- **Shutdown and cancellation are where people slip.** Closing without losing items, stopping a consumer that's waiting forever, and making sure a timed-out `put` didn't sneak its item in anyway.

**At SDE-2 level, they expect you to:** write L1 with waiting producers and consumers, explain the invariants that rule out lost and duplicated items, implement close with drain, and talk about backpressure in real systems (Node streams, Kafka consumer lag, HTTP 429 and 503). In a Java or Go round, they expect the same with a lock and two conditions, or a channel.

## The key idea

Three queues, two invariants:

```
 waiting producers         buffer (≤ capacity)           waiting consumers
 [ P3:item, P4:item ]  →   [ i1  i2  i3 ]   →            [ C1, C2 ]

 Invariant 1: if consumers are waiting, the buffer is empty.
 Invariant 2: if producers are waiting, the buffer is full.
```

So the operations are:

- **put:** a consumer is waiting? Hand over directly. Room? Push. Otherwise wait in line.
- **take:** item in the buffer? Pop it, then admit the first waiting producer into the freed slot. Otherwise wait in line.

Every item moves along exactly one path (directly to a consumer, or through the buffer), and every move happens in synchronous code. That's the whole argument for "no lost or duplicated items".

### Cancellation without losing items

A waiting producer's item is **not** in the buffer. It sits in the producer's waiter record. If the producer's signal fires, we remove that record from the queue and reject. The item was never accepted, so nothing is lost and nothing is duplicated. The same goes for consumers: an aborted consumer is removed from the queue before any item is assigned to it. In JavaScript the abort handler and the hand-off can't run at the same time, so there's no window where both happen.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `put`, `take`, FIFO waiters | Buffer plus two waiter queues. Hand-off directly to a waiting consumer. A take admits one waiting producer. |
| L2 | `close`, drain, async iterator | Reject waiting producers (their items weren't accepted). Keep buffered items. `take` rejects only when closed **and** empty. The iterator ends on `BufferClosedError`. |
| L3 | Stats, `AbortSignal`, priority | Counters updated at the single place each event happens. Waiters remove themselves on abort. The buffer becomes a binary heap ordered by (priority, insertion sequence). |

### Why reject waiting producers on close instead of accepting their items?

Close means "no more input", and the caller usually closes because it's shutting down. Accepting more items would make shutdown take longer and could take forever if producers keep arriving. Rejecting tells each producer clearly that its item was not accepted, so it can retry elsewhere or log it. Go's rule for channels is similar: sending on a closed channel fails.

### Why priority only inside the buffer?

Admission stays FIFO, so a flood of high-priority producers can't starve a producer that's already waiting. Priority affects which accepted item goes out first. Keeping these two separate makes both easy to reason about. A real system that needs priority admission usually uses separate queues per priority with separate limits.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
put(value: T, opts: PutOptions = {}): Promise<void> {
  if (this._closed) return Promise.reject(new BufferClosedError());
  if (opts.signal?.aborted) return Promise.reject(new AbortedError({ cause: opts.signal.reason }));
  const item = { value, priority: opts.priority ?? 0, seq: this.seq++ };

  const taker = this.takers.shift();
  if (taker) {                                   // direct hand-off
    taker.cleanup();
    this.s.puts++; this.s.takes++;
    taker.resolve(value);
    return Promise.resolve();
  }
  if (this.items.size < this.capacity) { this.push(item); return Promise.resolve(); }

  this.s.blockedPuts++;
  return new Promise<void>((resolve, reject) => {
    const signal = opts.signal;
    const onAbort = () => {
      this.putters = this.putters.filter((w) => w !== waiter);   // the item never entered
      reject(new AbortedError({ cause: signal?.reason }));
    };
    const waiter = { item, resolve, reject, cleanup: () => signal?.removeEventListener('abort', onAbort) };
    this.putters.push(waiter);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

take(opts: TakeOptions = {}): Promise<T> {
  if (opts.signal?.aborted) return Promise.reject(new AbortedError({ cause: opts.signal.reason }));
  const item = this.items.pop();
  if (item) {
    this.s.takes++;
    this.admitPutter();                           // a slot just opened
    return Promise.resolve(item.value);
  }
  if (this._closed) return Promise.reject(new BufferClosedError('buffer is closed and drained'));
  // ...otherwise park a consumer, the same way as put
}
```

The buffer is a small binary heap. Its comparison is "higher priority first, then lower sequence number", which gives FIFO among equal priorities. With every priority at 0 it behaves like a plain queue.

## The same problem with real threads (Java and Go)

| Concern | This JavaScript version | Java | Go |
| --- | --- | --- | --- |
| Built-in | None. | `ArrayBlockingQueue` / `LinkedBlockingQueue` (`put`, `take`, `offer(e, timeout)`, `poll(timeout)`); `PriorityBlockingQueue` is unbounded. | A buffered channel: `make(chan Job, 100)`. `ch <- job` is put, `<-ch` is take, `close(ch)` and `for job := range ch` drain. |
| How waiting works | A pending promise per waiter, in our own FIFO queue. | One `ReentrantLock` and two `Condition`s, `notFull` and `notEmpty`. `put` does `while (count == capacity) notFull.await();`. | The runtime parks goroutines in the channel's send and receive queues. |
| Why the `while` loop | Not needed: a promise resolves exactly once, and we hand items over directly. | **Spurious wake-ups**, and another thread may grab the slot between the signal and this thread waking up. Using `if` instead of `while` is the classic bug. | Not needed for channels. Needed with `sync.Cond`. |
| `signal` versus `signalAll` | Not relevant. | Use `signal()` on the specific condition. With a single `synchronized` monitor you must use `notifyAll()`, or a producer can wake another producer and everyone sleeps. | Not relevant. |
| Timeouts | `AbortSignal`. | `offer(e, 500, MILLISECONDS)` returns `false`; `poll(timeout)` returns `null`. | `select { case ch <- job: ... case <-ctx.Done(): ... }`. |
| Close and drain | `close()`, iterator stops when drained. | No close. Use a "poison pill" item per consumer, or an `ExecutorService` with `shutdown()` and `awaitTermination()`. | `close(ch)`; `range` stops after the buffer drains. Only the sender should close. |
| Fairness | FIFO waiters by construction. | `new ArrayBlockingQueue<>(n, true)` for FIFO thread order; the default is not fair. | Channel wait queues are FIFO. |

The main lesson: with threads, the hard part is **guarding shared state** and handling wake-ups correctly (`while` plus the right condition). In JavaScript you get atomic sections for free, and the hard part becomes **bookkeeping**: making sure every waiter is resolved or rejected exactly once, and removed from the queue when it's cancelled.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `put`, `take` | O(log capacity) | Heap push and pop. Without priority, a ring buffer gives O(1). |
| Waiter queue operations | O(1) amortised for shift; O(waiters) to remove an aborted waiter | A linked list with direct node references makes removal O(1). |
| `close` | O(waiters) | |
| `stats` | O(1) | |
| Space | O(capacity + waiters) | Memory is bounded by design, which is the point. |

## Common mistakes

1. **Unbounded queue.** Producers never wait, memory grows until the process dies. The bound **is** the feature.
2. **Forgetting to admit a waiting producer after a take.** The buffer has room, yet the producer waits forever.
3. **Pushing into the buffer while a consumer is waiting.** It works by accident until you add priorities or stats, and then counts and ordering go wrong. Hand off directly.
4. **Dropping buffered items on close.** Close must drain, not discard.
5. **Leaving waiting consumers hanging on close.** Their `for await` loops never end, and shutdown hangs.
6. **An aborted put whose item still lands in the buffer**, or an aborted take that still consumes an item. Remove the waiter from the queue in the abort handler, before anything can hand off to it.
7. **Not removing abort listeners.** Long-lived signals (one per request, shared by many operations) collect listeners and leak memory.
8. **Making priority affect admission without limits.** Low-priority producers can starve forever.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| FIFO pass-through | Basic order. |
| put waits while full, take admits it | Mistake 2. |
| take waits while empty, gets the hand-off | Mistake 3 (size stays 0). |
| FIFO waiters on both sides | Fairness. |
| 3 producers, 4 consumers, seeded interleaving | No item lost or duplicated under a reproducible random schedule. |
| per-producer order | Items from one producer stay in order. |
| drain after close, then reject | Mistake 4, and the end condition. |
| close rejects waiting consumers and producers | Mistake 5, and that accepted items survive. |
| close is idempotent | Safe shutdown code. |
| stats | Exact counts for normal, blocked and direct-hand-off paths. |
| aborted put with a fake-timer timeout | Mistake 6 (the item must not appear later). |
| aborted take does not consume | Mistake 6 on the consumer side. |
| already-aborted signal | Fail fast, no side effects. |
| priority order and FIFO ties | The heap ordering. |
| priority only inside the buffer | Admission stays FIFO (mistake 8). |

## How to test

```bash
cd practice/sde
npm test -- 105
npx vitest 105                  # watch mode
npx vitest run 105 -t "L2"      # one level
npm run test:solution -- 105
```

The many-producers test is deterministic: each producer and consumer yields to the others a random number of times, but the "random" numbers come from a seeded generator, so the schedule is the same on every run. Timeouts use `vi.useFakeTimers()` with an `AbortController`.

## Follow-up questions to expect

- **"How do you pick the capacity?"** From the latency you can accept and the throughput of consumers. By Little's law, items in the queue = arrival rate × time in queue. If consumers handle 1,000 items a second and you accept at most 200 ms of queueing, a capacity of about 200 is right. Bigger buffers only add delay; they don't add throughput.
- **"What should a producer do when the buffer is full and it can't wait?"** Choose a policy: block (this design), fail fast (`trySend`, HTTP 429 or 503 to the client), drop the oldest (fine for metrics and live video), or drop the newest. Kafka and other durable logs avoid the choice by writing to disk, and the "buffer" becomes consumer lag that you monitor.
- **"How does Node handle this for streams?"** Writable streams have a `highWaterMark`. `write()` returns `false` when the internal buffer is over it, and the producer should wait for `'drain'`. `pipeline()` and async iteration do this for you. Ignoring the `false` return is a common memory leak.
- **"Make it work across processes or machines."** Use a broker: RabbitMQ with prefetch limits, SQS with a fixed number of pollers, Redis lists with `BLPOP`, or Kafka partitions. Delivery becomes at-least-once, so consumers must be idempotent, and you need acknowledgements and dead-letter queues for items that keep failing.
- **"Can you make it lock-free in Java?"** Yes, for the single-producer, single-consumer case: a ring buffer with two atomic indexes, as in the LMAX Disruptor or JCTools' SPSC queues. With many producers and consumers, lock-free queues exist (`ConcurrentLinkedQueue` is lock-free but unbounded), but bounded multi-producer versions are much harder to get right.
