# 101 · Go-style Channels: Solution and analysis

## Why interviewers ask this

- **It tests whether you understand coordination, not just `async`/`await`.** Most JavaScript developers can await a promise. Fewer can build the thing that decides *which* waiting task gets woken, in what order, and what happens to the others. That's what a channel is.
- **Channels are the core of Go's concurrency model**, and many backend teams (Uber, Cloudflare, Docker, Kubernetes, CockroachDB) run on Go. Interviewers on mixed Node/Go teams like this question because it shows you can move between the two models.
- **It has real edge cases that trip people up:** what happens to blocked senders when a channel closes, why a `select` that has finished must not swallow a value from another channel, and why Go picks randomly among ready cases.

**At SDE-2 level, they expect you to:** build L1 cleanly with FIFO wait queues, get close semantics right, explain the difference between buffered and unbuffered channels, and sketch how `select` cancels its other waiters. You should also be able to compare this with how Go's runtime does it with real goroutines and locks.

## The key idea

A channel is three queues plus a flag:

```
               buffer (at most `capacity` values)
  senders ──►  [ v1 | v2 ]  ──► receivers
     │                             │
  sendq: blocked senders       recvq: blocked receivers
  (value + resolve)            (resolve)
```

Every operation tries the most direct path first:

- **send:** waiting receiver? Hand it over. Room in the buffer? Store it. Otherwise park in `sendq`.
- **receive:** value in the buffer? Take it, and pull the first blocked sender into the freed slot. Blocked sender (unbuffered)? Take its value directly. Closed? Return `ok: false`. Otherwise park in `recvq`.

Two invariants keep it simple. If anyone is in `recvq`, the buffer is empty. If anyone is in `sendq`, the buffer is full. So you never have to move items around in two directions.

### The select trick: one shared "done" flag

A waiting `select` parks **one waiter on every channel**. All of those waiters share a single `done` flag. The first channel that serves one of them sets `done = true` and removes the others:

```
select([recv a, recv b])
  a.recvq: [ W_a ]  ─┐
  b.recvq: [ W_b ]  ─┴─ share done = false

a.send('x')  → serves W_a → done = true → remove W_b from b.recvq
b.send('y')  → finds no active receiver → blocks (it does NOT go to the finished select)
```

Each waiter has an `active()` check. Queues skip inactive waiters, so even if cleanup were slow, a finished select could never be served twice.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | send, receive, buffering | Buffer array, `sendq` and `recvq` FIFO queues. A receive from a full buffer pulls one blocked sender in. |
| L2 | close, async iterator | Close wakes all receivers with `ok: false` and rejects blocked senders. Buffered values still drain. |
| L3 | trySend, tryReceive, select, after | Non-blocking primitives first, then `select` is "check readiness, pick randomly, otherwise park waiters with a shared flag". |

### Why reject blocked senders on close?

In Go, sending on a closed channel **panics**, including a sender that was already blocked. The rule exists because a closed channel means "no more values". If you let blocked senders deliver after close, receivers that already saw `ok: false` would miss data. Rejecting tells the producer clearly that its value was not delivered. The Go proverb is: **only the sender closes a channel**, never the receiver, exactly because closing from the wrong side causes these errors.

### Why random choice in select?

If select always picked the first ready case, a busy channel listed first would starve every channel after it. Go's runtime shuffles the case order on every `select`. Here the random number generator is injected so tests can force a choice (`rng: () => 0`) and check fairness with a seeded generator.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
trySend(value: T): boolean {
  if (this._closed) throw new ChannelClosedError('send on closed channel');
  const r = this.popActive(this.recvq);
  if (r) { r.fire({ value, ok: true }); return true; }   // direct hand-off
  if (this.buf.length < this.capacity) { this.buf.push(value); return true; }
  return false;                                           // would block
}

tryReceive(): RecvResult<T> | undefined {
  if (this.buf.length > 0) {
    const value = this.buf.shift() as T;
    const s = this.popActive(this.sendq);                 // refill the freed slot
    if (s) { this.buf.push(s.value); s.fire(); }
    return { value, ok: true };
  }
  const s = this.popActive(this.sendq);                   // unbuffered rendezvous
  if (s) { s.fire(); return { value: s.value, ok: true }; }
  if (this._closed) return { value: undefined, ok: false };
  return undefined;
}

// select, when nothing is ready yet:
return new Promise((resolve, reject) => {
  let done = false;
  const cleanups: Array<() => void> = [];
  const finish = () => { done = true; for (const c of cleanups) c(); };
  cases.forEach((c, index) => {
    if ('recv' in c) {
      cleanups.push(c.recv.addRecvWaiter({
        active: () => !done,
        fire: (r) => { finish(); resolve({ index, value: r.value, ok: r.ok }); },
      }));
    } else { /* same idea for send waiters, plus fail() for close */ }
  });
});
```

`send` and `receive` are thin wrappers: try the non-blocking version, and park a waiter if it returns `false` or `undefined`. Writing the non-blocking core first means L3 needs almost no new logic.

## The same problem with real threads (Java and Go)

This is the comparison interviewers like to ask about.

| Concern | This JavaScript version | Go runtime (`chan`) | Java |
| --- | --- | --- | --- |
| Who runs at the same time? | One thread. Code between two `await`s can't be interrupted. | Many goroutines on many OS threads, truly in parallel. | Many threads, truly in parallel. |
| Protecting the queues | Nothing needed. Each method runs to completion. | Each channel has an internal mutex (`hchan.lock`) held during every send and receive. | A `ReentrantLock` plus `Condition`s, or `synchronized` with `wait`/`notifyAll`. |
| "Block" | Return a pending promise. The event loop runs other tasks. | Park the goroutine (`gopark`); the scheduler runs another goroutine on that thread. | Park the OS thread (or a virtual thread in Java 21+). |
| select | Shared `done` flag. Safe because nothing interleaves. | Locks **all** involved channels in a fixed address order (to avoid deadlock), checks readiness, enqueues a `sudog` on each, and uses an atomic flag so only one case wins. | No built-in select. You'd poll several `BlockingQueue`s with timeouts, or use a single queue of tagged messages. |
| Closest built-in | None. | `chan T`, `make(chan T, n)`. | `SynchronousQueue` (unbuffered), `ArrayBlockingQueue` (buffered). |

The important point: in Go, the hard part of `select` is **locking several channels at once without deadlocking**, so the runtime always locks them in the same order. In JavaScript, single-threaded execution gives you that atomicity for free. What you still have to get right in both is the **"only one case wins, the rest are cancelled"** logic. In Go that's an atomic compare-and-swap on the waiting goroutine's `selectDone` field; here it's the shared `done` flag.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `send`, `receive`, `trySend`, `tryReceive` | O(1) amortised | `Array.shift` is O(n) in theory. A ring buffer or linked queue makes it O(1) for big buffers. Skipping inactive waiters is amortised O(1): each is skipped once. |
| `close` | O(waiters) | Wakes everyone once. |
| `select` (ready path) | O(cases) | One readiness check per case. |
| `select` (waiting path) | O(cases) to register, O(total queue length) to clean up | Cleanup filters each queue. A doubly linked waiter list would make removal O(1). |
| Space | O(capacity + waiters) | |

## Common mistakes

1. **Resolving `send` on an unbuffered channel immediately.** The whole point of capacity 0 is that the sender waits for a receiver. That's how Go uses unbuffered channels for synchronisation.
2. **Forgetting to pull a blocked sender into the buffer after a receive.** The sender then waits forever even though there's room.
3. **A finished `select` still listening on other channels.** It later swallows a value that should have gone to another receiver. This is the bug the "leaves the others untouched" test catches.
4. **Losing buffered values on close.** Close means "no more sends", not "throw away what's queued".
5. **Leaving blocked senders hanging forever on close.** Their promises never settle, which is a memory leak and a stuck producer.
6. **Always choosing the first ready case in `select`.** That starves later channels under load.
7. **Calling `close()` from the receiver side.** It races with senders, which then fail. Close from the producer, or use a separate "done" channel.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| unbuffered send waits for a receiver | Capacity 0 means rendezvous (mistake 1). |
| buffered send resolves until full, then the third waits | The buffer, plus the "pull a sender in" step (mistake 2). |
| FIFO order for blocked senders and receivers | Fairness of the wait queues. |
| pending receivers get `ok: false` on close | Close wakes everyone. |
| buffered values drain after close | Mistake 4. |
| send after close, blocked senders, double close | Mistake 5, and Go's close rules. |
| `for await` and the two-stage pipeline | The iterator ends exactly at close, and values pass through stages once. |
| select returns the ready case / uses the rng | The ready path and the injected random choice. |
| seeded fairness over 1000 selects | Mistake 6, deterministically. |
| default case | Non-blocking select, and it must not consume anything. |
| waits for the first case, leaves the others untouched | Mistake 3: cancellation of the losing waiters. |
| send case completes when a receiver arrives | Send cases park too. |
| `after()` as a timeout case | Timeout pattern with fake timers, and the late value is not swallowed. |

## How to test

```bash
cd practice/sde
npm test -- 101
npx vitest 101                  # watch mode
npx vitest run 101 -t "L2"      # one level
npm run test:solution -- 101
```

All concurrency here is controlled by the tests: they decide when each send or receive happens, and they use `flush()` (a fixed number of `await Promise.resolve()`) to let callbacks run. There are no real sleeps, so the results are the same every run.

## Follow-up questions to expect

- **"Why would I use channels in Node at all?"** For pipelines with backpressure: a fixed-size buffer between a fast producer (reading a file, a Kafka consumer) and a slow consumer (database writes). When the buffer is full, the producer waits instead of filling memory. Node streams do the same thing with `highWaterMark`.
- **"How does Go implement `select` without deadlocks?"** It sorts the channels by address and locks them in that order, so two selects over the same channels always lock in the same sequence. Then it either completes a ready case or enqueues a waiter on every channel and parks. Whoever wakes it first wins via an atomic flag, and the others are dequeued.
- **"What's a goroutine leak, and does this design have one?"** A goroutine blocked forever on a channel nobody will ever use again. The JavaScript equivalent is a promise that never settles, holding its closure in memory. Close channels from the producer side, and use timeouts or cancellation (`after()`, a done channel, or `AbortSignal`) for every wait that might not complete.
- **"Make this work across Node worker threads."** Promises can't cross threads. You'd use `MessageChannel` between workers, or a ring buffer in a `SharedArrayBuffer` coordinated with `Atomics.wait` and `Atomics.notify`. That's real shared memory, so you'd need the same care as Go's runtime: atomic indexes and memory ordering.
- **"Buffered or unbuffered: which should I choose?"** Unbuffered when you want a guarantee that the receiver has the value (a hand-off acts as a synchronisation point). Buffered to absorb bursts. A buffer doesn't fix a consumer that is slower on average; it only delays the moment the producer has to wait.
