# 09 · Background job scheduler

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

An in-process scheduler for recurring background jobs (reports, syncs, digests). Each job runs on a fixed interval, failed runs are retried with exponential backoff, and a global concurrency limit stops too many jobs running at once. `src/scheduler.ts` is the core (`add`, `tick`, `drain`, `run`). It uses `src/retry.ts` (retry loop), `src/semaphore.ts` (concurrency limit) and `src/timing.ts` (clock, schedule maths, backoff). In production a timer calls `tick()` every second. In the tests, a manual clock and a fake `sleep` keep everything deterministic, and `tests/helpers.ts` has small helpers.

## Your job
1. Run `npm test -- 09`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 09` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Some tests in `tests/index.test.ts` fail. Start there.

### From customers and support

> **Ticket #6120 (internal: data team)**
> "On busy nights the worker is tied up by the nightly report for 10 to 20 minutes. When it finishes, the `sync` job (every minute) runs 10 to 20 times back to back, and the partner API rate-limits us. We only ever want one pending `sync` at a time. If it's late, run it once."

> **Ticket #6134 (internal: platform team)**
> "Our job config says `retryDelayMs: 1000`, and the docs say the waits are 1 s, 2 s, 4 s. The logs show the first retry after 2 s, then 4 s, then 8 s. Jobs that fail three times now take 14 s instead of 7 s to give up, which breaks our alert timing."

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in `tests/` or `checks/`.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands

```bash
npm test -- 09               # visible tests against src/
npx vitest 09                # watch mode while you work
npm run check -- 09          # visible tests + hidden-style checks against src/
npm run test:solution -- 09  # the same tests against the reference solution
```

When you're done, read [SOLUTION.md](../answers/09-job-scheduler/SOLUTION.md). It contains spoilers.
