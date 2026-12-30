# 088 · Async LLM Job API

**Topic:** async APIs for long LLM work · **Why it matters:** summarising a 300-page PDF or running an agent can take minutes, far longer than an HTTP request should stay open. The standard answer is "submit a job, get an id, poll or receive a webhook".

Build the core of such an API in memory: jobs, status polling, signed webhook callbacks with retries, cancellation and result expiry. The LLM call, clock, HTTP delivery and sleep are injected. Write your code in `src/index.ts`.

```bash
npm test -- 088
npm run test:solution -- 088
```

---

## L1 · Submit returns an id, poll the status

```ts
const api = new JobApi({ run: (input, signal) => llm.summarise(input, { signal }), now: Date.now });
const id = api.submit('long document...'); // 'job_1'
api.get(id);         // { id, status: 'running', createdAt }
await api.wait(id);  // { id, status: 'succeeded', result: '...', createdAt, finishedAt }
```

- `submit(input)`: `input` must be a non-empty string (after trimming), otherwise throw an `Error` whose message contains `"input"`. Ids come from `newId()` if given, otherwise `job_1`, `job_2`, ... Call `run(input, signal)` **synchronously** inside `submit` and return the id. The job's status is `'running'` and `createdAt` is `now()`.
- When `run` resolves: status `'succeeded'`, `result`, and `finishedAt = now()`. When it rejects **or throws synchronously**: status `'failed'` and `error` = the error's `message`.
- `get(id)` returns a fresh `JobView` object, or `undefined` for an unknown id. Keys that have no value (`result`, `error`, `finishedAt`) are **left out**, not set to `undefined`.
- `wait(id)` resolves with the view once the job has finished **and** its webhook delivery (L2) is over. Unknown id → reject with an `Error` whose message contains `"unknown job"`.

## L2 · Webhook callback with a signature

- `sign(secret, timestamp, body)` returns `'sha256=' + HMAC-SHA256(secret, `${timestamp}.${body}`)` as lowercase hex (use `node:crypto`).
- `verifySignature(secret, body, headers, now, toleranceMs = 300_000)` returns `true` only if the `x-webhook-timestamp` and `x-webhook-signature` headers are present, `|now - timestamp| <= toleranceMs`, and the signature matches. Compare with `crypto.timingSafeEqual`.
- `submit(input, { webhookUrl })` requires `deliver` and `secret` in the options, otherwise throw an `Error` whose message contains `"webhook"`.
- When a job with a webhook finishes, call `deliver(url, body, headers)`:
  - `body = JSON.stringify({ id, status, result, error })` (undefined fields drop out).
  - `headers = { 'content-type': 'application/json', 'x-webhook-timestamp': String(now()), 'x-webhook-signature': sign(...) }`, re-signed with a fresh timestamp on every attempt.
  - A 2xx status is success. A status ≥ 500, a 429, or a thrown error is retried after `await sleep(1000 * 2 ** (attempt - 1))`, up to `maxDeliveryAttempts` (default 3) attempts in total. Any other status stops without retrying.
- `deliveries(id)` returns every attempt: `{ attempt, status }` or `{ attempt, error }`.

## L3 · Cancellation and result expiry

- `cancel(id)`: if the job is running, abort the `AbortSignal` that was passed to `run`, set status `'cancelled'` and `finishedAt = now()`, send the webhook (if any) with `{ id, status: 'cancelled' }`, and return `true`. A result or error that `run` produces later is ignored. Return `false` for unknown or already finished jobs.
- `resultTtlMs` (default `Infinity`): once `now() - finishedAt >= resultTtlMs`, `get` and `wait` return `{ id, status: 'expired', createdAt, finishedAt }`, with no result or error. Running jobs never expire.
- `sweep()` deletes all expired jobs and returns how many it deleted. After that, `get` returns `undefined` for them.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
