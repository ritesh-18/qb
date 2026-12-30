# 102 · CountDownLatch and CyclicBarrier

**Topic:** concurrency, synchronisation primitives · **Asked at:** Amazon, Goldman Sachs, Morgan Stanley, Atlassian, and Java-heavy backend teams that also ask about Node

Build two classic coordination tools from `java.util.concurrent` for async JavaScript: a **latch** (wait until N things have happened) and a **barrier** (N tasks wait for each other, then all continue together). Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 102                  # your code
npm run test:solution -- 102     # the reference solution
```

---

## L1 · CountDownLatch

```ts
const ready = new CountDownLatch(3);
for (const svc of [db, cache, queue]) svc.connect().then(() => ready.countDown());
await ready.wait();             // resolves true once all three have counted down
```

- `new CountDownLatch(count)`. Throw a `RangeError` if `count` isn't an integer of at least 0.
- `countDown()` lowers the count by 1. At 0 it does nothing (the count never goes negative). When the count reaches 0, every waiter is released.
- `getCount()` returns the current count.
- `wait(): Promise<boolean>` resolves `true` once the count is 0. If it's already 0, it resolves `true` straight away.
- A latch is **one-shot**: once open, it stays open.

## L2 · CyclicBarrier

```ts
const barrier = new CyclicBarrier(3, () => console.log('phase done'));
// in each of 3 workers:
await barrier.arrive();         // waits until all 3 have arrived
```

- `new CyclicBarrier(parties, barrierAction?)`. Throw a `RangeError` if `parties` isn't an integer of at least 1.
- `arrive(): Promise<number>`. The first `parties - 1` callers wait. When the last party arrives, the barrier **trips**:
  1. The `barrierAction` (if any) runs **once**, synchronously, by the last arriver, **before** any waiter is released.
  2. All waiters are released.
  3. A new generation starts, so the same barrier can be used again.
- The resolved number is the **arrival index**, like Java's `await()`: `parties - 1` for the first to arrive, down to `0` for the last.
- `getParties()`, `getNumberWaiting()` (parties waiting in the current generation), and `getTripCount()` (how many times the barrier has tripped).

## L3 · Broken barriers, timeouts, abort, reset

If one party gives up, the others would wait forever. So any failure **breaks** the barrier for everyone.

- `arrive({ timeoutMs?, signal? })`:
  - If `timeoutMs` passes before the barrier trips, the barrier breaks with reason `'timeout'`.
  - If `signal` fires while waiting, the barrier breaks with reason `'abort'`. If the signal is **already** aborted when `arrive` is called, the barrier breaks and that call rejects straight away.
- If the `barrierAction` throws, the barrier breaks with reason `'action'`. Everyone, including the last arriver, rejects. The error's `cause` is the thrown error.
- When the barrier breaks, every waiter rejects with `BrokenBarrierError`, whose `reason` is `'timeout' | 'abort' | 'action' | 'reset'`.
- While broken, `isBroken()` is `true` and every new `arrive()` rejects at once with `BrokenBarrierError`.
- `reset()`: if parties are waiting, they reject with reason `'reset'`. Then a fresh, unbroken generation starts.
- A timer from a generation that already tripped must **not** affect a later generation.
- Latch timeout: `latch.wait({ timeoutMs })` resolves `false` if the count hasn't reached 0 in time (like Java's `await(timeout)`). It never rejects.

The tests use `vi.useFakeTimers()` for timeouts and `AbortController` for abort.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
