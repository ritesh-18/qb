# 069 · Guardrails pipeline

**Topic:** LLM safety infrastructure · **Why it matters:** production LLM apps wrap every model call in checks: PII, prompt injection and topic filters on the way in; toxicity, leaked secrets and format checks on the way out. The pipeline that runs them decides latency, cost and what happens when a check itself breaks.

Build a guardrails pipeline with input and output stages, then blocking vs warning rules with short-circuiting, then async checks with timeouts and a full report. Write your code in `src/index.ts`.

```bash
npm test -- 069
npm run test:solution -- 069
```

The LLM is a function you pass in. Time comes from an injectable `now()` (default `() => Date.now()`), so tests can use fake timers.

---

## L1 · Run input checks, then output checks

```ts
const p = new GuardrailsPipeline([
  { name: 'pii', stage: 'input', run: (t) => ({ pass: !/\d{10}/.test(t), reason: 'phone number' }) },
  { name: 'no-urls', stage: 'output', run: (t) => ({ pass: !t.includes('http') }) },
]);
const r = await p.guard('What is GST?', llm);   // { status: 'ok', output: '...', inputReport, outputReport }
```

- A `Check` is `{ name, stage: 'input' | 'output', run(text, { signal }) }`. `run` returns `{ pass, reason? }`, either directly or as a promise.
- `new GuardrailsPipeline(checks, { now? })`. Two checks with the same name throw an `Error` whose message contains `"duplicate"`.
- `runInput(text)` / `runOutput(text)` run that stage's checks **one at a time, in the order given**, and return a `Report`:
  - `{ stage, allowed, blockedBy, warnings, results, totalMs }`.
  - `results` has one `CheckOutcome` per check of the stage, in order: `{ name, status, severity, reason?, durationMs }`. `status` is `'pass'` or `'fail'`; `reason` is copied from the check's result only when it has one. `severity` is `'block'` unless set (L2).
  - `allowed` is `false` when a blocking check fails. `blockedBy` is the name of the **first** such check, or `null`. `warnings` is `[]` at L1.
  - `durationMs` is `now()` after the check minus `now()` before it. `totalMs` is the same for the whole stage.
- `guard(input, llm)`:
  - Run input checks. If blocked → `{ status: 'blocked-input', output: null, inputReport, outputReport: null }` and **don't call the LLM**.
  - Otherwise `output = await llm(input)`. If the LLM throws, let the error propagate.
  - Run output checks on the output. If blocked → `{ status: 'blocked-output', output: null, ... }`. Otherwise `{ status: 'ok', output, inputReport, outputReport }`.

## L2 · Blocking vs warning rules, short-circuit

- `severity: 'warn'` on a check: when it fails, it doesn't block; its name goes into `warnings` (in check order).
- **Short-circuit:** in sequential mode, after the first **blocking** failure, don't run the remaining checks of that stage. Report them with `status: 'skipped'`, `durationMs: 0`, and their severity. A **warn** failure doesn't short-circuit.
- **Fail closed:** if `run` throws (synchronously or by rejecting), the status is `'error'` with `reason` = the error's message, and it counts as a failure of that check's severity.

## L3 · Async checks with timeouts and an aggregated report

- Options: `new GuardrailsPipeline(checks, { now?, mode = 'sequential', defaultTimeoutMs = 1000 })`. `defaultTimeoutMs` must be `> 0`, or throw a `RangeError` (the same for a check's own `timeoutMs`).
- Every check runs with a timeout: `check.timeoutMs ?? defaultTimeoutMs`. If it hasn't settled in time:
  - status `'timeout'`, `reason` containing `"timed out"`, and the `signal` passed to `run` is **aborted**.
  - `onTimeout: 'fail'` (default) counts it as a failure of its severity. `onTimeout: 'pass'` doesn't count it as a failure, but adds its name to `warnings`.
- Clear the timer when a check finishes in time: no timers should be left running.
- `mode: 'parallel'` starts all of the stage's checks at once and waits for all of them (no skipping). `results` stay in the declared order, and `blockedBy` is the first blocking failure in that order. `totalMs` is then about the slowest check, not the sum.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
