# 101 · Go-style Channels

**Topic:** concurrency, async coordination, CSP (communicating sequential processes) · **Asked at:** Uber, Google, Cloudflare, Razorpay, and any team that writes Go services next to Node ones

Build Go's channels in TypeScript: a typed pipe that async tasks use to hand values to each other, with optional buffering, `close`, and `select`. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 101                  # your code
npm run test:solution -- 101     # the reference solution
```

---

## L1 · Unbuffered and buffered channels

```ts
const ch = new Channel<string>();       // unbuffered: capacity 0
const sending = ch.send('hello');       // waits: nobody is receiving yet
const r = await ch.receive();           // { value: 'hello', ok: true }
await sending;                          // now resolved

const jobs = new Channel<number>(2);    // buffered: capacity 2
await jobs.send(1);                     // resolves at once (room in the buffer)
await jobs.send(2);                     // resolves at once
jobs.send(3);                           // waits until someone receives
```

- `new Channel<T>(capacity = 0)`. Throw a `RangeError` if `capacity` isn't an integer of at least 0. Expose `capacity` as a readonly property and `length` (how many values are in the buffer right now).
- `send(value): Promise<void>` resolves when the channel has **accepted** the value:
  - If a receiver is waiting, hand the value straight to it.
  - Otherwise, if the buffer has room, put the value in the buffer.
  - Otherwise wait. For an unbuffered channel, this means waiting until a receiver takes it.
- `receive(): Promise<RecvResult<T>>`, where `RecvResult<T>` is `{ value: T, ok: true } | { value: undefined, ok: false }` (like Go's `v, ok := <-ch`). In L1, `ok` is always `true`.
  - If the buffer has values, take the oldest. If a sender was waiting for room, its value moves into the freed slot and its `send` resolves.
  - If the buffer is empty but a sender is waiting (unbuffered case), take its value and resolve its `send`.
  - Otherwise wait.
- **FIFO:** waiting senders deliver in the order they called `send`. Waiting receivers are served in the order they called `receive`.

## L2 · close() and async iteration

- `close()` marks the channel closed. Calling it twice throws `ChannelClosedError`.
- After close:
  - Values already in the buffer can still be received with `ok: true`. When the buffer is empty, `receive()` resolves `{ value: undefined, ok: false }` straight away.
  - Receivers that were waiting at the moment of close resolve `{ value: undefined, ok: false }`.
  - `send()` returns a promise that rejects with `ChannelClosedError`. Senders that were blocked at the moment of close also reject with `ChannelClosedError`.
- `closed` getter.
- `[Symbol.asyncIterator]()`: `for await (const v of ch)` yields values until the channel is closed **and** drained.

## L3 · select(), default case, timeouts

```ts
const r = await select([{ recv: results }, { recv: after(1000) }]);
if (r.index === 1) console.log('timed out');
```

- `trySend(value): boolean`: deliver now if it wouldn't block (returns `true`), or return `false` without changing anything. Throws `ChannelClosedError` on a closed channel.
- `tryReceive(): RecvResult<T> | undefined`: receive now if possible, or return `undefined`. On a closed, drained channel it returns `{ value: undefined, ok: false }`.
- `select(cases, opts?)` where each case is `{ recv: channel }` or `{ send: channel, value }`. It resolves with a `SelectResult`:
  - a receive case wins: `{ index, value, ok }`
  - a send case wins: `{ index }` (exactly this, with no other keys)
  - the default case: `{ index: -1 }`
- Rules:
  1. If one or more cases can complete **right now**, pick one **uniformly at random** with `opts.rng` (default `Math.random`): `ready[Math.floor(rng() * ready.length)]`, where `ready` lists the ready case indexes in order. Receiving from a closed channel and sending to a closed channel both count as ready. A send case on a closed channel rejects with `ChannelClosedError`.
  2. If nothing is ready and `opts.default` is `true`, resolve `{ index: -1 }` and change nothing.
  3. Otherwise wait for the **first** case that becomes ready. Only that case happens. A finished `select` must not take a value from, or deliver a value to, any other channel later.
  4. `select([])` without a default rejects with a `RangeError`.
- `after(ms): Channel<number>`: a channel with capacity 1 that receives the value `ms` once, after `ms` milliseconds (`setTimeout`). The tests use fake timers.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
