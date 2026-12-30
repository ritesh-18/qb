# 007 · Leaky bucket request shaper

**Topic:** rate limiting, traffic shaping, scheduling fairness · **Asked at:** backend and infrastructure loops (Amazon, Cloudflare, Zerodha, Juspay), often as "protect a slow downstream service"

A token bucket (question 005) **rejects** excess requests. A leaky bucket **queues** them and lets them out at a steady rate, like water dripping from a hole in a bucket. Build one that's driven by a `tick()` call, so time is fully under your control in tests. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 007                # your code
npm run test:solution -- 007   # the reference solution
```

---

## L1 · Queue and release at a fixed rate

```ts
const bucket = new LeakyBucket<Request>({ leakPerTick: 2 });
bucket.submit(r1); bucket.submit(r2); bucket.submit(r3);
bucket.tick(); // [r1, r2]  (call tick() every 100 ms from a timer in real code)
bucket.tick(); // [r3]
bucket.tick(); // []
```

- `new LeakyBucket<T>({ leakPerTick })`. `leakPerTick` must be an integer of at least 1, or the constructor throws a `RangeError`.
- `submit(item)` adds the item to the queue and returns `true`.
- `tick()` removes and returns up to `leakPerTick` items, oldest first (FIFO).
- `size` (a getter) is the number of queued items.
- With 100,000 items queued, draining them must stay fast. Don't use `Array.shift()` on one big array.

## L2 · A bounded queue

- Optional `maxQueue` (integer ≥ 1, otherwise `RangeError`). When `size` has reached `maxQueue`, `submit` returns `false` and doesn't queue the item. Once `tick()` frees space, `submit` works again.
- `stats()` returns `{ accepted, rejected, released }`: items queued, items turned away, and items returned by `tick()`.

## L3 · Priorities and per-client fairness

`submit(item, { priority?, client? })`. `priority` is a number (default 0, higher goes first). `client` is a string (default `''`). A non-finite priority throws a `RangeError`, checked before the full-queue check.

- `tick()` always releases from the **highest** priority that has items. A high-priority item submitted later jumps ahead of queued lower-priority items.
- Within one priority, release **round-robin across clients**: one item from the first client, then one from the next, and so on. Within one client, items come out FIFO.
- The rotation order is the order in which clients joined that priority level. After a client is served, it goes to the back of the rotation if it still has items. A client with no items left leaves the rotation, and if it submits again later it joins at the back.
- `maxQueue` counts all items across all priorities and clients.
- With every item at the default priority and client, the behaviour is exactly L1's FIFO.

Example with `leakPerTick: 2`: client `noisy` submits 4 items, then client `quiet` submits 2. The ticks release `[noisy1, quiet1]`, `[noisy2, quiet2]`, `[noisy3, noisy4]`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
