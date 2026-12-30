# 040 · RPM and TPM limiter: Solution and analysis

## Why interviewers ask this

- **Every LLM provider has two limits at once.** OpenAI, Anthropic, Azure OpenAI and Google all publish per-model limits on requests per minute and tokens per minute (Anthropic splits tokens into input and output). Hitting either one gives a 429. Teams that run batch jobs, agents or multi-tenant SaaS on top of an LLM have to manage this themselves.
- **It's a twist on a classic.** Most engineers know token bucket or sliding window for "N requests per second". The twist is that the cost of a request (tokens) isn't known until it finishes, so you reserve an estimate and reconcile later.
- **The L3 part is a real product problem.** In a B2B app, one customer running a big import shouldn't make every other customer's chat slow. That's fairness, and it's what interviewers probe after the basics.

**What they expect from a 2-year AI engineer:** a correct sliding window (L1), the reserve-and-reconcile idea and how to compute a wait time (L2), and a simple fair scheduler with per-model limits (L3). You should also say that the client-side limiter is a courtesy: the provider is the real authority, so you still need retries on 429 (see question 039).

## The key idea

Keep a log of every grant in the last minute, oldest first, with its token count. Both limits are checks against that log:

```
window = last 60 s                           now
──────────────[ g1:600 ][ g2:300 ][ g3:? ]──▶
requests in window = 2      (rpm check)
tokens in window   = 900    (tpm check: 900 + estimate ≤ tpm?)

reconcile(g1, 200)  →  tokens in window = 500   (refund 400)
```

Expired grants fall off the front, so the log is a queue. Keeping a running token total means each check is O(1) apart from removing expired entries.

**Reserve and reconcile.** Before the call, you only have an estimate: prompt tokens (which you can count) plus `max_tokens` for the output (the most it could be). Reserve that. When the response arrives with `usage.input_tokens` and `usage.output_tokens`, replace the estimate with the real number. Reserving `max_tokens` is pessimistic, which is why the refund matters: without it, your effective TPM may be half of what you pay for. Providers do something similar on their side; OpenAI's docs say the rate limit counts `max_tokens` toward TPM when the request arrives.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | RPM | Sliding window log; a grant expires at exactly `t + window`; running counters. |
| L2 | TPM | Reserve the estimate, reconcile with actual usage; reject estimates that can never fit; compute the wait from the log. |
| L3 | Per-model, multi-tenant | One limiter per model; round-robin over tenants with a persistent cursor; FIFO within a tenant. |

### Why a sliding window log and not a fixed window
A fixed window ("reset at the top of each minute") lets a client send `rpm` requests at 12:00:59 and another `rpm` at 12:01:00: double the rate in two seconds. Providers measure over a rolling period, so a fixed-window client still gets 429s. The log is exact. Its cost is memory proportional to RPM, which is small for LLM limits (thousands, not millions). A token bucket, which refills continuously, is the other good answer and uses O(1) memory; mention it.

### How `waitTimeMs` works
For RPM: if the window is full, we need the grant at position `count − rpm` to expire. For TPM: walk the log from the oldest grant, subtracting tokens, until the new request would fit; the wait is when that grant expires. The answer is the larger of the two. A scheduler can use it to sleep exactly as long as needed instead of polling.

### Fairness: round-robin with FIFO per tenant
First-come-first-served lets a tenant that queues 10 000 requests block everyone for minutes. Round-robin gives each tenant with work one grant per turn. The cursor is kept between `pump` calls, so the tenant after the last one served goes next. Within a tenant, requests stay in order, which users expect. The cost is head-of-line blocking: a tenant whose next request is for a busy model waits even if its later requests are for a free model. That's a deliberate simplicity trade-off. Weighted fair queueing (paid tiers get more turns) and deficit round-robin (fairness by tokens instead of by requests) are the usual next steps.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The limiter:

```ts
tryAcquire(estimatedTokens = 0): Lease | null {
  this.check(estimatedTokens);                 // < 0 or > tpm: RangeError
  const now = this.prune();                    // drop grants with at + windowMs <= now
  if (this.entries.length >= this.rpm) return null;
  if (this.used + estimatedTokens > this.tpm) return null;
  const lease = { id: this.nextId++, at: now, estimatedTokens };
  this.entries.push({ id: lease.id, at: now, tokens: estimatedTokens, reconciled: false });
  this.used += estimatedTokens;
  return lease;
}

waitTimeMs(estimatedTokens = 0): number {
  this.check(estimatedTokens);
  const now = this.prune();
  let wait = 0;
  if (this.entries.length >= this.rpm) wait = this.entries[this.entries.length - this.rpm]!.at + this.windowMs - now;
  let excess = this.used + estimatedTokens - this.tpm;
  for (const e of this.entries) {
    if (excess <= 0) break;
    excess -= e.tokens;
    if (excess <= 0) wait = Math.max(wait, e.at + this.windowMs - now);
  }
  return wait;
}
```

The fair scheduler's loop:

```ts
for (;;) {
  let granted = false;
  for (let step = 0; step < n && !granted; step++) {
    const idx = (this.cursor + step) % n;
    const head = this.queues.get(tenants[idx]!)![0];
    if (!head) continue;
    const lease = this.limiters.get(head.model)!.tryAcquire(head.tokens);
    if (!lease) continue;                      // this tenant waits; try the next one
    this.queues.get(tenants[idx]!)!.shift();
    head.resolve(lease);
    grants.push({ tenant: tenants[idx]!, model: head.model, lease });
    this.cursor = (idx + 1) % n;
    granted = true;
  }
  if (!granted) return grants;
}
```

## Complexity

- **tryAcquire, usage:** amortised O(1). Each grant is added once and removed once; the running total avoids summing the log.
- **reconcile:** O(w), where w is the grants in the window, to find the lease. A `Map` from id to entry makes it O(1).
- **waitTimeMs:** O(w) in the worst case.
- **pump:** O(g × T), where g is grants made and T is the number of tenants. A list of only the tenants with work makes it faster when most are idle.
- **Space:** O(w) per model, plus the queued requests.

## Common mistakes

1. A fixed window that resets every minute, allowing double bursts at the boundary.
2. Counting only requests and ignoring tokens, so one long-document request uses up the whole TPM.
3. Never reconciling, so pessimistic estimates waste most of your capacity.
4. Allowing a request larger than `tpm`. It can never succeed and blocks its tenant forever.
5. Summing the whole log on every call, which turns a hot path into O(n).
6. Resetting the round-robin position on every `pump`, so the first tenant always goes first and fairness is lost.
7. Using one shared limiter for all models, although each model has its own limits.
8. Treating the client-side limiter as a guarantee. Several servers share the same API key, and the provider's counting may differ from yours, so still handle 429.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| allows rpm, then null | The basic limit and `usage`. |
| sliding window at 59 999 / 60 000 / 60 001 | Expiry is exact and the window slides. |
| custom window | `windowMs` isn't hard-coded. |
| non-positive rpm | Constructor validation. |
| 100k calls | Running counters, not re-summing. |
| reserves estimated tokens | The TPM check uses `≤`. |
| never-fit and negative estimates | Fail fast instead of waiting forever. |
| reconcile refund and charge | Both directions change capacity. |
| twice / expired | Double reconcile is a bug; an expired lease is harmless. |
| waitTimeMs | RPM wait, TPM wait with partial and full freeing. |
| round-robin | A, B, A, and the cursor; promises resolve. |
| flood | A noisy tenant can't starve a quiet one. |
| per-model, FIFO | Separate limiters, and head-of-line blocking within a tenant. |
| unknown model, too big | Rejections with specific errors. |
| reconcile frees tokens | L2's refund helps waiting tenants in L3. |

## How to test

```bash
cd practice/ai
npm test -- 040
npx vitest 040                  # watch mode
npx vitest run 040 -t "L2"      # one level
npm run test:solution -- 040
```

## Follow-up questions to expect

- **"You have 20 server instances sharing one API key. Now what?"** Move the window to Redis: a sorted set per model with timestamps as scores, updated in a Lua script so the check and the insert are atomic. Or split the limit, giving each instance 1/20 of it, which is simpler but wastes capacity when load is uneven.
- **"How do you estimate tokens before the call?"** Count the prompt with the model's tokenizer (or a token-counting endpoint) and add `max_tokens`. If that wastes too much, use a typical output length from your logs, and rely on reconcile and retries for the rare long reply.
- **"Requests per minute or tokens per minute: which one do you hit first?"** It depends on the workload. Chat with short messages hits RPM. RAG with long contexts or document summarisation hits TPM. Measure both and alert before either reaches the limit.
- **"How would you give paying customers more capacity?"** Weighted fair queueing: a tenant with weight 3 gets three turns per round. Or give each tenant its own quota limiter in front of the shared provider limiter, so one tenant can never use more than its share.
- **"What about the provider's limits on batch APIs?"** Batch APIs (OpenAI Batch, Anthropic Message Batches) have separate, larger queues and run asynchronously at a discount. Move non-interactive work there instead of competing with live users for the same RPM and TPM.
