# 09 · Background job scheduler: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Scheduler bugs are about *when* things happen and *what is shared*. You'll need to reason about async ordering, not just values.
- **Reading unfamiliar code fast.** `run()` is 30 lines and holds four of the six bugs. Spot that early.
- **Using AI critically.** The concurrency bug is the classic "release outside `finally`". An assistant will often fix the symptom (add a release in `catch`) instead of the structure.
- **Explaining fixes.** Expect "what is drift and why does it matter?" and "why must state change before the `await`?"

Interviewers score: number of bugs fixed, quality of fixes, whether you wrote tests for the tickets, and how you used the AI.

## Suggested approach for the 45 minutes

1. **0 to 5 min.** `npm test -- 09`. Four failures: grid timing, retry count, payload, and "other jobs after a failure".
2. **5 to 12 min.** Read `tick()` and `run()` together. Write down the lifecycle of one run: dispatched → waiting for a slot → running → retries → recorded → slot released.
3. **12 to 30 min.** Fix the four failures. Commit each one.
4. **30 to 45 min.** Ticket #6120 is about runs that are *waiting* for a slot (look at what `tick()` checks and when it gets set). Ticket #6134 is a number: check the backoff formula.
5. **Last 5 min.** `npm run check -- 09`, then notes.

## The bugs

| # | Level | File | Short name |
| --- | --- | --- | --- |
| 1 | L1 | scheduler.ts | Next run computed from finish time (drift) |
| 2 | L1 | retry.ts | `maxRetries` treated as max attempts |
| 3 | L2 | scheduler.ts | Retries share one mutable payload |
| 4 | L2 | scheduler.ts | Concurrency slot not released when a run fails |
| 5 | L3 | scheduler.ts | Waiting runs aren't counted, so runs pile up |
| 6 | L3 | timing.ts | Backoff starts at 2 x base |

### Bug 1 (L1): Next run computed from finish time (drift)

- **Symptom:** a job with a 1000 ms interval that takes 300 ms runs at 0 and 2000, and misses 1000. In production, every run starts a bit later than the last one.
- **Where:** `src/scheduler.ts`, the `finally` block of `run`.
- **Root cause:** `tick()` correctly sets the next run on the job's grid (`nextSlot(scheduledFor, ...)`). Then, when the run finishes, the `finally` block overwrites it with `finishTime + interval`. Each run's duration is added to the schedule, so "every hour" slowly becomes "every hour and four minutes".
- **Fix:**
  ```diff
     } finally {
  -      state.nextRunAt = clock.now() + def.intervalMs;
  +      this.semaphore.release();
         state.running--;
     }
  ```
  (The `+ release` line is the fix for Bug 4. Remove the overwrite either way.)
- **How to find it:** grep for every assignment to `nextRunAt`. There are two, and they disagree.
- **Good prompt for the AI:** "List every place `nextRunAt` is written. For a 1000 ms job that takes 300 ms, what is `nextRunAt` after the first run finishes?"
- **Where AI goes wrong:** it may suggest subtracting the run time (`clock.now() - (finishedAt - startedAt) + interval`) or rounding to the interval. Those are patches on top of the wrong base. The schedule should come from the planned time, which `tick()` already does.

### Bug 2 (L1): `maxRetries` treated as max attempts

- **Symptom:** with `maxRetries: 2` the handler is called 2 times, not 3. With `maxRetries: 0` it's never called at all.
- **Where:** `src/retry.ts`, `runWithRetry`.
- **Root cause:** retries are attempts *after the first*, so the attempt count is `maxRetries + 1`. The code uses `maxRetries` as the attempt count. The doc comment on `RetryOptions` states the rule.
- **Fix:**
  ```diff
  -  const maxAttempts = options.maxRetries;
  +  const maxAttempts = options.maxRetries + 1;
  ```
- **How to find it:** check the edge case `maxRetries: 0`. "No retries" must still mean one attempt.
- **Good prompt for the AI:** "According to the doc comment, how many attempts should `maxRetries: 0` and `maxRetries: 2` make? How many does the loop make?"
- **Where AI goes wrong:** it may change the loop to `attempt <= maxAttempts + 1` *and* leave `maxAttempts` as is. The count is right but `RetriesExhaustedError.attempts` is now wrong by one. Fix the definition, not the loop.

### Bug 3 (L2): Retries share one mutable payload

- **Symptom:** the second attempt sees `processed: [1, 2]` instead of `[2]`. The handler's changes from the failed attempt leak into the retry.
- **Where:** `src/scheduler.ts`, `run`. The symptom shows up inside the handler (the test), but the cause is where the payload is copied.
- **Root cause:** the payload is cloned once per *run*, outside the retry closure, so every attempt in that run gets the same object. Handlers often change their payload (append progress, pop items). A retry must start from the original state, or it skips or repeats work.
- **Fix:**
  ```diff
  -    const payload = structuredClone(def.payload);
       try {
         const { attempts } = await runWithRetry(
  -        (attempt) => def.handler(payload, { attempt, scheduledFor }),
  +        (attempt) => def.handler(structuredClone(def.payload), { attempt, scheduledFor }),
  ```
- **How to find it:** the test "does not let one run change the payload of the next run" passes, but "gives every attempt the original payload" fails. So the copy happens per run but not per attempt. Find the clone and check which scope it's in.
- **Good prompt for the AI:** "How many times is `structuredClone` called for one run with two attempts? Which objects do the two attempts share?"
- **Where AI goes wrong:** it may suggest `Object.freeze(def.payload)`, or tell the handler author not to mutate. Freezing throws inside the handler (or is shallow and misses nested arrays). Asking users to be careful doesn't scale. The scheduler owns the payload, so the scheduler should give each attempt a fresh copy.

### Bug 4 (L2): Concurrency slot not released when a run fails

- **Symptom:** with `concurrency: 1`, after one job fails, no other job ever runs again. The failing job looks fine in the history. The *other* job is the one that breaks.
- **Where:** `src/scheduler.ts`, `run`. `semaphore.release()` is inside `try`, after the success path.
- **Root cause:** when the retries run out, control jumps to `catch`, skipping the release. Each failure leaks one slot. After `concurrency` failures, the scheduler is silently dead.
- **Fix:**
  ```diff
         this.history.push({ ... status: 'succeeded', attempts });
  -      this.semaphore.release();
       } catch (err) {
       ...
       } finally {
  +      this.semaphore.release();
         state.running--;
       }
  ```
- **How to find it:** a job that never runs, after an unrelated failure, suggests a leaked resource. Log `semaphore.inUse` and `semaphore.waiting` after each tick: `inUse` stays at the limit with nothing running.
- **Good prompt for the AI:** "Trace `semaphore.acquire()` and `release()` through `run()` for a run that fails every attempt. Is every acquire matched by a release on every path?"
- **Where AI goes wrong (the trap in this question):** the common fix is to add a second `this.semaphore.release()` inside `catch`. That passes the test but leaves two releases to keep in sync, and any exception thrown inside `catch` (for example while building the history record) still leaks. Worse, some assistants add a timeout that force-releases slots. Acquire/release pairs belong in `try`/`finally`, once.

### Bug 5 (L3): Waiting runs aren't counted, so runs pile up

- **Ticket:** #6120, `sync` runs 10 to 20 times in a row after a long report.
- **Where:** `src/scheduler.ts`, `tick` and `run`.
- **Root cause:** `tick()` skips a job if `state.running > 0`. But `running` is only increased in `run()` *after* `await this.semaphore.acquire()`. A run that is waiting for a slot isn't counted, so every tick dispatches another one, and they all queue up behind the long job. This is check-then-act across an `await`: the check (`running > 0`) and the act (`running++`) are separated by a wait.
- **Fix:**
  ```diff
         state.nextRunAt = nextSlot(scheduledFor, state.def.intervalMs, now);
  +      state.running++;
         this.track(this.run(state, scheduledFor));
   ...
       await this.semaphore.acquire();
  -    state.running++;
  ```
- **How to find it:** reproduce: concurrency 1, a long job holding the slot, a 1-second job, tick four times, release, count runs. Then print `running` after each tick. It stays 0.
- **Good prompt for the AI:** "`tick()` checks `state.running` to prevent overlap. At what point does `running` become 1 for a run that has to wait for a slot? What happens on the ticks in between?"
- **Where AI goes wrong:** it may suggest de-duplicating in the semaphore's waiter queue, or adding a `pending` flag next to `running`. Both work but add a second source of truth. Counting a run as soon as it's dispatched is the one-line fix.

### Bug 6 (L3): Backoff starts at 2 x base

- **Ticket:** #6134, waits of 2 s, 4 s, 8 s instead of 1 s, 2 s, 4 s.
- **Where:** `src/timing.ts`, `backoffDelay`.
- **Root cause:** `retryNumber` starts at 1 (the doc comment says so, and `retry.ts` passes `attempt - 1`, which is 1 for the first retry). `2 ** 1` is 2, so the first wait is already doubled.
- **Fix:**
  ```diff
  -  return baseDelayMs * 2 ** retryNumber;
  +  return baseDelayMs * 2 ** (retryNumber - 1);
  ```
- **How to find it:** write the table: retry 1 → base, retry 2 → 2 x base, retry 3 → 4 x base. Then compute what the function returns for 1, 2, 3.
- **Good prompt for the AI:** "What does `backoffDelay(1000, n)` return for n = 1, 2, 3? What should it return according to its doc comment? Which side should change, the caller or the function?"
- **Where AI goes wrong:** it may change the caller in `retry.ts` to pass `attempt - 2`. That also gives the right numbers, but then `retryNumber` no longer means "1 for the first retry", which breaks the function's documented contract for any other caller.

## Regression tests to write

```ts
it('does not pile up runs of a job that is waiting for a slot', async () => {
  const { clock, scheduler } = setup(1);
  const gate = deferred();
  let syncRuns = 0;
  scheduler.add({ name: 'report', intervalMs: 60_000, payload: null, handler: () => gate.promise });
  scheduler.add({ name: 'sync', intervalMs: 1000, startAt: 1000, payload: null, handler: async () => { syncRuns++; } });
  for (const t of [0, 1000, 2000, 3000]) { clock.set(t); scheduler.tick(); await settle(); }
  gate.resolve();
  await scheduler.drain();
  expect(syncRuns).toBe(1);
});

it('waits base, 2 x base, 4 x base between retries', async () => {
  const { clock, scheduler, sleeps } = setup();
  scheduler.add({ name: 'x', intervalMs: 60_000, payload: null, maxRetries: 3, retryDelayMs: 100,
    handler: async () => { throw new Error('no'); } });
  await runAt(scheduler, clock, 0);
  expect(sleeps).toEqual([100, 200, 400]);
});
```

## Using AI well in this round

1. **Ask it to draw the timeline.** "For these ticks, list every state change in order" is how you find Bugs 1 and 5.
2. **Ask about every exit path.** "For success, failure and an exception in the catch block, is the slot released?" finds Bug 4 and the weak fix for it.
3. **Ask which objects are shared.** "Which objects do two attempts share?" finds Bug 3.
4. **Make it read the doc comments.** Bugs 2 and 6 contradict comments that sit right above the code.
5. **Ask for the smallest change and where it belongs.** Several bugs have a "fix in the caller" version that works but breaks a contract.
6. **Check it didn't change the tests or helpers.** Changing `settle()` to wait longer or editing expected arrays is a common "fix".
7. **Run the whole suite after each fix,** because Bugs 1, 4 and 5 all touch the same `finally` block and `tick()`.

## How to test

```bash
npm test -- 09               # visible tests against src/
npm run check -- 09          # visible tests + checks against src/
npm run test:solution -- 09  # visible tests against solution/
npm run check:solution -- 09 # everything against solution/
```

## What interviewers ask afterwards

- **What is schedule drift, and when is it acceptable?** Scheduling from the finish time adds each run's duration to the schedule. It's fine for "at least N minutes between runs" (fixed delay). It's wrong for "every hour on the hour" (fixed rate). Know which one you need. Java's `scheduleAtFixedRate` and `scheduleWithFixedDelay` are the classic pair.
- **How would you stop this class of bug in future?** Acquire and release resources in one helper (`withSlot(fn)` using `try`/`finally`) so callers can't get it wrong. Lint for `await` between a check and the state change it guards. Tests with a fake clock that cover slow jobs, failing jobs and busy workers.
- **How does this work with several worker processes?** In-memory `running` counts only cover one process. Use a database row lock or a lease (`UPDATE jobs SET locked_until = now() + 5 min WHERE name = $1 AND locked_until < now()`), or a queue like BullMQ or SQS where each run is one message.
- **Retries and idempotency?** A retry may repeat side effects from the failed attempt (an email sent before the crash). Handlers should be idempotent: use an idempotency key per `scheduledFor`, and check it before sending.
- **Should backoff have jitter?** Yes. When many jobs fail at the same time (a shared dependency goes down), pure exponential backoff makes them all retry together. Add random jitter (for example "full jitter": a random delay between 0 and the backoff).
