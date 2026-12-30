# 110 · Event Loop Simulator

**Topic:** event loop, macrotasks and microtasks, Node.js internals · **Asked at:** nearly every JavaScript/Node backend loop (Flipkart, Swiggy, Razorpay, Microsoft, Atlassian), usually as "what does this code print?"

Build a simulator of the JavaScript event loop with virtual time. Then use it to answer the "what order does this print in?" questions by construction instead of by memory. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 110                  # your code
npm run test:solution -- 110     # the reference solution
```

Nothing here uses real timers. Programs are written against the simulator's own API (`loop.setTimeout`, `loop.queueMicrotask`, ...), and `loop.log(line)` records output.

---

## L1 · Task queue and microtask queue

```ts
const loop = new EventLoop();
loop.run(() => {
  loop.log('script start');
  loop.queueTask(() => loop.log('task'));
  loop.queueMicrotask(() => loop.log('micro'));
  loop.log('script end');
});
// → ['script start', 'script end', 'micro', 'task']
```

- `run(main)` runs `main` as the first task and then keeps going until there's nothing left to do. It returns `loop.output` (the array of logged lines). Calling `run` a second time throws an `Error` containing `once`.
- `queueTask(cb)` adds a **macrotask** to the end of a FIFO task queue.
- `queueMicrotask(cb)` adds a **microtask** to the end of a FIFO microtask queue.
- **The rule:** after every task (including `main`), run microtasks until the microtask queue is empty, *including microtasks queued by other microtasks*. Only then take the next task.

## L2 · Timers and virtual time

- `setTimeout(cb, delay = 0)` returns a numeric id. The timer is due at `now + delay`. A negative or `NaN` delay counts as `0`.
- `clearTimeout(id)` cancels a timer that hasn't run yet. Unknown ids are ignored.
- `now` is the virtual time in milliseconds, starting at `0`.
- The loop's rule in this model: **if the task queue isn't empty, run the next task.** Otherwise, if there are timers, take the one with the smallest due time (ties: the one created first), move `now` forward to its due time if needed, and run it as a task. Otherwise, stop.
- So queued tasks always run before timers, even timers that are already due, and a `setTimeout(0)` created inside a timer runs after other timers due at the same moment.

## L3 · Node's phases, `nextTick`, and starvation

`NodeEventLoop` has the same `log`, `output`, `now`, `queueMicrotask`, `setTimeout`, `clearTimeout` and `run`, plus:

- `nextTick(cb)`: a queue with higher priority than microtasks. After each callback, run **all** ticks (including ticks queued by ticks), then **all** microtasks; if microtasks queued more ticks, repeat.
- `setTimeout(cb, delay = 1)`: like Node, any delay outside `1 ... 2^31-1` (including `0`) becomes `1`.
- `setImmediate(cb)`: runs in the check phase.
- `addIO(cb, afterMs = 0)`: simulates an I/O operation that completes at `now + afterMs`. Its callback runs in the poll phase.
- **One loop iteration:**
  1. If nothing can run at the current time (no immediates, no due timers, no completed I/O), move `now` to the earliest timer or I/O time.
  2. **Timers phase:** run every timer due at or before `now`, by due time then creation order. Skip timers cleared by an earlier callback.
  3. **Poll phase:** run every I/O callback that has completed, by completion time then creation order.
  4. **Check phase:** run the immediates that were queued **before this phase began**. Immediates queued during the check phase wait for the next iteration.
  5. Repeat while there are timers, I/O operations or immediates left.
- Ticks and microtasks are drained after **every** callback, not once per phase.

Both loops take `{ microtaskLimit }` (default `10_000`). If one drain runs more than that many ticks plus microtasks, throw `StarvationError` (its message contains `<limit> microtasks`) out of `run` instead of hanging forever.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
