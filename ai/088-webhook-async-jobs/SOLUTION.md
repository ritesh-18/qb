# 088 · Async LLM Job API: Solution and analysis

## Why interviewers ask this

- **Long LLM work doesn't fit in one HTTP request.** Load balancers and gateways often cut connections after 30 to 120 seconds, mobile clients drop off, and agents can run for many minutes. OpenAI's and Anthropic's batch APIs, and most document-processing products, use the same pattern: submit, get an id, then poll or receive a webhook.
- **It tests API design.** What states exist, which transitions are allowed, what happens when a cancel and a result race each other, and how long results are kept.
- **Webhooks are a security topic.** Anyone can POST to your customer's webhook URL. Signing with HMAC (a hash keyed with a shared secret) plus a timestamp is how Stripe, GitHub and Slack let receivers check that a call is genuine and recent.

**What they expect from a 2-year AI engineer:** a clean state machine with polling (L1), correct HMAC signing with replay protection and sensible retry rules (L2), and cancellation that actually stops the work plus an expiry policy for stored results (L3).

## The key idea

A job is a small state machine. Only one transition out of `running` is allowed, and the first one wins:

```
            ┌── run resolves ──▶ succeeded ─┐
 running ───┼── run rejects ───▶ failed    ─┼──▶ (webhook) ──▶ wait() resolves
            └── cancel() ──────▶ cancelled ─┘
                                     │ now - finishedAt >= ttl
                                     ▼
                                  expired  ──▶ sweep() deletes
```

The guard `if (job.status !== 'running') return` in `finish` is what makes the race between cancel and a late result safe.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Submit, get, wait | Start `run` synchronously and return at once. Handle sync throws as failures. Views leave out empty keys. |
| L2 | Signed webhooks | HMAC over `timestamp.body`. Re-sign each attempt. Retry only on 5xx, 429 or network errors. `wait` covers delivery. |
| L3 | Cancel and expiry | `AbortController` passed to `run`. First transition wins. Expiry computed lazily on read, with `sweep` to free memory. |

### Why sign the timestamp too
If only the body is signed, an attacker who captured one webhook can send it again a week later and it still verifies. Signing `timestamp.body` and rejecting old timestamps limits replays to the tolerance window. Receivers that need full protection also store recent event ids and drop repeats.

### Why `timingSafeEqual`
A normal string comparison stops at the first different character, so response timing can leak how much of a guessed signature was right. A constant-time comparison removes that signal. Check the lengths first, because `timingSafeEqual` throws on buffers of different length.

### Why not retry on every failure
A 5xx or a network error may be temporary. A 404 or 410 means the endpoint is gone, and a 400 means the receiver rejected the payload. Retrying those wastes work and can get your IP blocked. 429 is a request to slow down, so it is retried with backoff.

### Why cancellation needs the signal
Setting the status to `cancelled` without aborting the LLM call keeps paying for tokens nobody will read. Passing the `AbortSignal` into `run` lets the HTTP client cancel the streaming request.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core:

```ts
export function sign(secret: string, timestamp: number, body: string): string {
  return 'sha256=' + createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

private async finish(job: Job, status: 'succeeded' | 'failed' | 'cancelled', data: { result?: string; error?: string }) {
  if (job.status !== 'running') return; // first transition wins
  job.status = status;
  job.result = data.result;
  job.error = data.error;
  job.finishedAt = this.opts.now();
  if (job.webhookUrl) await this.deliverWebhook(job, job.webhookUrl);
  job.markDone();
}

cancel(id: string): boolean {
  const job = this.jobs.get(id);
  if (!job || job.status !== 'running') return false;
  job.controller.abort();
  void this.finish(job, 'cancelled', {});
  return true;
}
```

## Complexity

- `submit`, `get`, `cancel`: O(1).
- Webhook delivery: O(attempts), each signing O(body size).
- `sweep`: O(number of jobs).
- Space: O(jobs + delivery records). Expired jobs keep using memory until `sweep` runs, so run it on a timer in a real service.

## Common mistakes

1. Awaiting the LLM call inside `submit`, which makes the "async" API synchronous.
2. Letting a late result overwrite `cancelled`, so the client sees a job flip back to `succeeded`.
3. Cancelling without aborting the underlying request, so tokens are still generated and billed.
4. Signing only the body, which allows replays, or comparing signatures with `===`.
5. Retrying 4xx responses, or retrying forever with no backoff.
6. Building a new timestamp but reusing the old signature on retries, so receivers with a tolerance window reject later attempts.
7. Keeping results forever. Results often contain user data, so an expiry is both a memory concern and a privacy requirement.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| submit returns at once, status running | The API is really asynchronous. |
| finished job view | Result and finish time recorded with the injected clock. |
| async and sync failures | Both failure paths become `failed`. |
| newId and input | Injection points are used. |
| unknown ids, empty input | Clear errors. |
| sign / verify, tampered body, wrong secret, old timestamp, missing header | The signature scheme is correct and strict. |
| signed delivery | Exact body, headers and a verifiable signature. |
| 503, network error, 500 → 3 attempts, sleeps 1000 and 2000 | Retry rules and backoff. |
| 410 not retried | Permanent failures stop. |
| webhook without config | Misconfiguration fails at submit, not silently later. |
| cancel aborts, ignores late result | The race is handled. |
| cancel on finished or unknown | Returns false, no state change. |
| cancelled webhook | Clients are told about cancellations. |
| expiry boundary at exactly ttl | Lazy expiry and data hiding. |
| sweep | Memory is freed; running jobs are safe. |

## How to test

```bash
cd practice/ai
npm test -- 088
npx vitest 088                  # watch mode
npx vitest run 088 -t "L2"      # one level
npm run test:solution -- 088
```

## Follow-up questions to expect

- **"How does this scale to many servers?"** Store jobs in a database or Redis, put work on a durable queue, and run workers separately from the API servers. `get` reads from the store. Cancellation becomes a flag that the worker checks, or a message on a channel the worker listens to.
- **"Polling or webhooks?"** Offer both. Polling is simple and works behind firewalls. Webhooks avoid wasted requests. For a UI, server-sent events or a WebSocket that streams progress is often better than either.
- **"How do clients avoid submitting the same job twice?"** Accept an `Idempotency-Key` header and return the existing job id for a repeated key, the way Stripe does.
- **"What if the webhook keeps failing?"** After the last attempt, mark the delivery as failed, keep the result available for polling until expiry, and show failed deliveries in a dashboard so the customer can fix their endpoint and request a resend.
- **"What should the webhook body contain?"** Often just the id and status, not the result. The client then fetches the result with its own credentials. That keeps large or sensitive results out of webhook logs.
