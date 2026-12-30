# 108 · Race Conditions in Bank Transfers

**Topic:** race conditions, mutexes, deadlock, deterministic testing · **Asked at:** fintech and payments loops (Razorpay, PhonePe, Paytm, Stripe, Goldman Sachs), and any interview that asks "is this code thread-safe?"

Show a race condition, fix it with locks, then cause and fix a deadlock. You'll build a small **deterministic scheduler** so that every interleaving is reproducible from a seed, instead of hoping a race shows up. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 108                  # your code
npm run test:solution -- 108     # the reference solution
```

---

## L1 · A deterministic scheduler, and a transfer that loses money

### `mulberry32(seed)`

Returns a function that produces numbers in `[0, 1)`. The same seed always gives the same sequence. Use this standard algorithm:

```ts
let a = seed >>> 0;
return () => {
  a = (a + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
```

### `Scheduler`

```ts
const s = new Scheduler({ seed: 7 });          // or { pick: (ready) => 0 } for round-robin
s.spawn('t1', async (pause) => { step1(); await pause(); step2(); });
s.spawn('t2', async (pause) => { ... });
const trace = await s.run();                   // e.g. ['t1', 't2', 't2', 't1']
```

- Tasks are cooperative: they only give way to each other at `await pause()`. **Only one task runs between two scheduling decisions.**
- `spawn(name, fn)` registers a task. It doesn't start yet. Spawning after `run()` has started throws.
- `run()` keeps a **ready queue** of tasks waiting to be resumed:
  1. At the start, every task is in the ready queue, in spawn order.
  2. Each step, call `pick(readyNames)` to choose an index into the ready queue, remove that task, append its name to the trace, and resume it (start it, or return from its `pause()`).
  3. Wait until the resumed task has paused again (it goes to the **back** of the ready queue), finished, or got stuck waiting on something else. Hint: `new Promise((r) => setImmediate(r))` resolves only after all pending promise callbacks have run.
  4. Repeat until the ready queue is empty.
- The default `pick` is `(ready) => Math.floor(rng() * ready.length)` with `rng = mulberry32(seed ?? 1)`. A custom `pick` returning `0` every time gives round-robin.
- `run()` resolves with the trace (the names in the order they were resumed). If a task throws, `run()` rejects with that error. If the ready queue is empty but some tasks haven't finished, they're blocked forever: reject with `new DeadlockError(blockedNames, trace)` (L3 uses this).

### `Bank`

- `new Bank({ A: 100, B: 0 })`, `balance(id)`, `total()`.
- `balance` with an unknown id throws an `Error` whose message contains `unknown account`.
- `transferNaive(from, to, amount, pause?)` resolves `true` if it moved the money and `false` if `from` had too little. `pause` defaults to a function that resolves at once. It must do **exactly** these steps:

  ```
  a = balance(from);  await pause();
  if (a < amount) return false;
  set from = a - amount;  await pause();
  b = balance(to);  await pause();
  set to = b + amount;  return true;
  ```

- Validation (as a rejected promise): unknown account → `Error` containing `unknown account`. `from === to`, or `amount` not a positive finite number → `RangeError`.

## L2 · An async mutex fixes it

- `AsyncMutex`:
  - `acquire()` resolves with a `release()` function. Waiters get the lock **first come, first served**.
  - Calling a `release` function a second time does nothing. It must never release a lock that someone else now holds.
  - `locked` (is it held?) and `waiting` (how many are queued).
  - `runExclusive(fn)` acquires, runs `fn`, and always releases, even if `fn` throws.
- `Bank.transferLocked(from, to, amount, pause?)`: acquire `from`'s mutex, `await pause()`, acquire `to`'s mutex, then do the same steps as the naive version, then release both. Each account has its own mutex.
- With locks, the total balance never changes and no balance goes negative, whatever the interleaving.

## L3 · Deadlock, and how to avoid it

- `transferLocked('A', 'B')` running alongside `transferLocked('B', 'A')` can deadlock: each holds one lock and waits for the other. Your scheduler must detect it (`DeadlockError` with the blocked task names, in spawn order) and the same seed must reproduce the same trace.
- `Bank.transferOrdered(from, to, amount, pause?)`: like `transferLocked`, but always acquire the two mutexes in **sorted id order** (`'A'` before `'B'`), with the `pause()` between the two acquires. It must never deadlock.
- `acquire({ timeoutMs })`: if the lock isn't granted within `timeoutMs`, reject with `LockTimeoutError` and **remove the waiter from the queue**, so a later release doesn't hand the lock to someone who has given up. A waiter that gets the lock in time must not be rejected later.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
