# 069 · Guardrails pipeline: Solution and analysis

## Why interviewers ask this

- **Every serious LLM product has one.** NVIDIA NeMo Guardrails, Guardrails AI, AWS Bedrock Guardrails and Azure AI Content Safety all package the same shape: checks before the model, checks after it, and a policy that decides what happens. Interviewers want to know if you can build and reason about that layer, not only call a model.
- **The hard parts are operational.** What happens when the moderation API is slow? When a regex throws? When a warning-level rule fails? Whether you run checks in sequence or in parallel changes latency and cost. These are the questions that matter at 2 a.m. during an incident.
- **It's a clean async design exercise.** Promise racing, abort signals, timers that must be cleared, sync and async functions handled the same way, and a report you can log and debug from.

**What's expected from a 2-year AI engineer:** a clear stage model and a guard flow that never calls the LLM on blocked input (L1), severities, short-circuiting and fail-closed errors (L2), and correct timeout handling with abort and parallel mode (L3). You should also discuss fail-open vs fail-closed per check, and how you'd observe the pipeline in production.

## The key idea

```
user input ─▶ [input checks] ─blocked?─▶ refuse
                    │ ok
                    ▼
                 LLM call
                    │
                    ▼
             [output checks] ─blocked?─▶ withhold the reply
                    │ ok
                    ▼
                 reply + reports (for logs)
```

Each check produces an **outcome**, and the stage turns outcomes into a **decision**:

| outcome | severity block | severity warn |
| --- | --- | --- |
| pass | ok | ok |
| fail / error | **blocks** (and short-circuits) | warning |
| timeout, `onTimeout: 'fail'` | **blocks** | warning |
| timeout, `onTimeout: 'pass'` | warning | warning |

Fail closed by default: if a safety check can't give an answer, treat it as a failure. Some checks (a "tone" check, say) can be marked fail-open (`onTimeout: 'pass'`) because availability matters more there.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Stages, report, guard | Never call the LLM on blocked input; a report per stage for logging. |
| L2 | Severity, short-circuit, errors | Skip work after a block; thrown errors become `'error'` outcomes, never crashes. |
| L3 | Timeouts, abort, parallel | `Promise.race` with a timer; abort the check's signal; always clear the timer; results in declared order. |

**Sequential vs parallel.** Sequential with short-circuit is cheapest: put cheap, likely-to-fail checks (regex, length) first and expensive ones (an LLM-as-judge or a moderation API) last. Parallel has the lowest latency: total time is the slowest check, not the sum. A common production mix is cheap local checks in sequence, then the remote checks in parallel.

**Why abort on timeout?** `Promise.race` stops *waiting*, but the check keeps running and may keep a network request open. Passing an `AbortSignal` lets the check cancel its `fetch`. Without it, timeouts quietly pile up work on a struggling dependency.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). One check with a timeout:

```ts
private async runOne(check: Check, text: string): Promise<CheckOutcome> {
  const severity = check.severity ?? 'block';
  const timeoutMs = check.timeoutMs ?? this.defaultTimeoutMs;
  const controller = new AbortController();
  const start = this.now();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError(`timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  const work = Promise.resolve().then(() => check.run(text, { signal: controller.signal }));

  try {
    const res = await Promise.race([work, timeout]);
    return { name: check.name, status: res.pass ? 'pass' : 'fail', severity, durationMs: this.now() - start /* + reason */ };
  } catch (e) {
    const status = e instanceof TimeoutError ? 'timeout' : 'error';
    return { name: check.name, status, severity, reason: e instanceof Error ? e.message : String(e), durationMs: this.now() - start };
  } finally {
    clearTimeout(timer);
    work.catch(() => {}); // late rejection after a timeout must not become an unhandled rejection
  }
}
```

`Promise.resolve().then(() => check.run(...))` handles three cases in one line: a sync result, a promise, and a sync `throw` (which becomes a rejection instead of escaping).

## Complexity

Let `C` be the number of checks in a stage and `t_i` their run times.

- Sequential: time Σ t_i in the worst case, less with short-circuit. O(C) memory.
- Parallel: time max(t_i), each capped by its timeout. O(C) memory and C requests in flight at once.
- Report building: O(C).

## Common mistakes

1. Calling the LLM before input checks finish, "to save time", and then throwing away the result. You still paid for it, and it may have done something.
2. Letting a thrown error in one check crash the whole request, or worse, be caught and treated as a pass (fail-open by accident).
3. Not clearing the timeout timer, so every request leaves a timer behind; under load this keeps the process busy and makes tests hang.
4. Using `Promise.race` without aborting, so timed-out calls keep running.
5. Returning parallel results in completion order, so reports change from run to run.
6. Forgetting the unhandled rejection from a check that fails after it has already timed out.
7. Only logging "blocked" without which check and why. You can't tune false positives without the report.
8. Treating all checks the same. Some should block, some should only warn, and fail-open vs fail-closed is a per-check decision.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| runs input checks in order | Stage filtering, order, report shape, sync and async checks. |
| failing check blocks | `blockedBy` and `reason`. |
| guard happy path, blocked input | The LLM is never called on blocked input. |
| blocked output | The reply is withheld. |
| text passed, LLM error propagates, duplicates | Contract details. |
| warn checks | Non-blocking failures become warnings. |
| short-circuit | Later checks are skipped and not called. |
| warn doesn't short-circuit | Only blocking failures stop the stage. |
| sync and async throws | Fail closed, with the error message as reason. |
| timeout, abort | Fail closed, `durationMs` from the clock, signal aborted. |
| `onTimeout: 'pass'` | Fail-open option with a warning. |
| default timeout, validation | Pipeline-level default; `RangeError`. |
| parallel vs sequential | Latency is max vs sum; order kept. |
| timer cleared | No leftover timers after a fast check. |

## How to test

```bash
cd practice/ai
npm test -- 069
npx vitest 069                  # watch mode
npx vitest run 069 -t "L2"      # one level
npm run test:solution -- 069
```

## Follow-up questions to expect

- **"Output checks add latency to streaming responses. What do you do?"** Check in chunks as tokens stream (for example per sentence), stop the stream when a chunk fails, and run a full check at the end. Or show the reply only after a fast check, and run slower checks in the background with the option to retract.
- **"How do you choose between fail-open and fail-closed?"** By the cost of each error. A PII leak or a harmful answer is worse than a refused question, so those fail closed. A style or tone check can fail open. Write the decision down per check.
- **"How would you monitor this?"** Log every report with request id, check names, statuses and durations. Dashboard the block rate per check, timeout rate and p95 latency. A jump in one check's block rate usually means a bad deploy or an attack.
- **"Can checks change the text instead of just pass or fail?"** Yes. Let a check return a transformed text (redacted, truncated), feed it to the next check, and record that it changed. Keep the order deterministic.
- **"Should guardrails be an LLM call?"** Sometimes. An LLM judge handles nuanced policies but is slow and costly. Put it last, behind cheap checks, with a timeout, and cache results for repeated inputs.
