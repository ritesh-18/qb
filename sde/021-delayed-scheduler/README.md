# 021 · Timer wheel / delayed task scheduler

**Topic:** timers, heaps, scheduling · **Asked at:** Uber, Amazon, Rubrik, Atlassian, Razorpay, Microsoft

Build a scheduler that runs callbacks at a time in the future, like a tiny `setTimeout`/`setInterval` engine. It uses an injected clock, and a `tick()` method that runs everything that's due, the way a real event loop does when it wakes up. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 021                  # your code
npm run test:solution -- 021     # the reference solution
```

---

## L1 · Schedule and tick

```ts
let t = 0;
const s = new Scheduler({ now: () => t });
s.schedule((ctx) => sendReminder(), 100);
t = 99;  s.tick();    // 0: not due yet
t = 100; s.tick();    // 1: ran, ctx = { scheduledAt: 100, runAt: 100, skipped: 0 }
```

- `schedule(fn, delayMs)` returns a task id (a string). The task is due at `now() + delayMs`.
- `tick()` runs **every** task whose due time is `<= now()`, in due-time order. Tasks due at the same time run in the order they were scheduled. It returns the number of callbacks it ran.
- Each callback gets `{ scheduledAt, runAt, skipped }`: the planned time, the value of `now()` when `tick` ran, and `0` (L3 uses `skipped`).
- A one-off task runs once and is then removed. `pending` is the number of tasks still scheduled.
- `delayMs` must be a finite number `>= 0`, or throw a `RangeError`.

## L2 · Cancel, reschedule, many timers

- `cancel(id)` removes the task and returns `true`. Unknown, finished or already-cancelled ids return `false`.
- `reschedule(id, delayMs)` moves a pending task so it's due at `now() + delayMs`. It returns `false` if the task isn't pending. The task must still run only once.
- `nextDueTime()` returns the due time of the earliest pending task, or `undefined`. Cancelled tasks don't count.
- A callback may cancel another task that is due in the same `tick`; the cancelled one must not run.
- **Efficiency:** scheduling 100,000 tasks, cancelling half, and ticking once must take well under 1.5 s. Use a **heap**, not a sorted array.

## L3 · Repeating tasks, drift correction, missed runs

- `scheduleRepeating(fn, intervalMs, { policy = 'skip', startDelayMs = intervalMs })` returns an id. `intervalMs` must be `> 0`, or throw a `RangeError`. `cancel(id)` stops it, including from inside its own callback. It counts as one task in `pending`.
- **No drift:** the next run is planned from the **planned** time, not from when it actually ran. Planned times are `start, start + interval, start + 2 × interval, ...` however late `tick` is called.
- **Missed runs**, when `tick` is called after several slots have passed:
  - `'skip'`: run **once**, for the most recent due slot. `ctx.scheduledAt` is that slot, `ctx.skipped` is the number of earlier slots skipped. The next run is the slot after it.
  - `'catch-up'`: run once for **every** missed slot, in order, all in this `tick`, each with its own `scheduledAt`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
