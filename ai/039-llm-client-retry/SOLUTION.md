# 039 · Resilient LLM client: Solution and analysis

## Why interviewers ask this

- **LLM APIs fail in ordinary ways, often.** Rate limits (429), overload errors (Anthropic returns 529, others return 503), slow responses during peak hours, and full regional outages all happen. Every serious AI product, from Cursor to customer-support bots, has a layer like this between the app and the provider.
- **It tests whether you know which failures to retry.** Retrying a 400 wastes money and time. Not retrying a 429 makes users see errors that would have cleared in a second.
- **It's a well-known reliability pattern set:** exponential backoff with jitter, respecting `retry-after`, timeouts with cancellation, fallback, and circuit breakers. Interviewers want to hear the reason for each, not only the code.

**What they expect from a 2-year AI engineer:** correct retry classification and backoff (L1), `retry-after` and timeouts that really cancel the request (L2), and a fallback chain with a circuit breaker you can explain (L3). Mention that the official SDKs (Anthropic, OpenAI) already retry a couple of times by default, and that gateways such as LiteLLM, Portkey or OpenRouter offer fallback as a service.

## The key idea

Each failure answers one question: **is waiting likely to help?**

```
error ──▶ 400/401/404?  ──yes──▶ throw now (it will fail the same way again)
   │
   └──▶ 408/429/5xx/timeout ──▶ breaker tripped?  ──yes──▶ next provider
                                      │
                                      └──▶ retry-after given? ──yes──▶ sleep(retry-after) ──▶ retry
                                                 │                    (too long? next provider)
                                                 └──▶ sleep(backoff with jitter) ──▶ retry
                                                       (attempts used up? next provider)
```

**Exponential backoff** doubles the wait each time, so a struggling server gets more breathing room. **Jitter** adds randomness so that thousands of clients that failed at the same moment don't all retry at the same moment, which is called a "thundering herd". AWS's well-known article on backoff compares "full jitter" and "equal jitter"; we use equal jitter here because it keeps a minimum wait and is easy to test.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Retries with backoff | Classify errors first; equal jitter; no sleep after the last attempt; collect all errors. |
| L2 | `retry-after`, timeouts | The server's hint beats our formula; a too-long hint means fall back; one `AbortController` per attempt. |
| L3 | Fallback, circuit breaker | Fresh attempts per provider; breaker counts consecutive failures, opens, and allows one trial after the cooldown. |

### Why the timeout must abort
`Promise.race` with a timer makes *your* code stop waiting, but the HTTP request keeps running. You still pay for the tokens, and the connection stays busy. Passing `signal` to `fetch` (or to the SDK's `signal` option) cancels the request for real. The test checks that the signal is aborted, not only that the promise rejects.

### What the circuit breaker buys you
Without a breaker, every request during an outage spends its full retry budget on the broken provider before falling back: four attempts and several seconds of backoff, per user request. The breaker remembers that the provider is down, so later requests go straight to the fallback. After the cooldown, one **trial** request checks whether the provider has recovered. If it fails, the breaker re-opens immediately, without another round of retries. This is the pattern from Michael Nygard's *Release It!*, also used by Netflix's Hystrix and resilience4j.

### Not falling back on a 400
A 400 means the request itself is wrong: too many tokens, a bad parameter, an invalid image. Sending it to another provider usually gives the same error, and it hides the bug. A 401 is a configuration problem you want to see loudly. Some teams do fall back on content-policy refusals or on 401 from a single misconfigured key; that's a product decision worth mentioning.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The core loop:

```ts
for (const provider of this.o.providers) {
  const state = this.o.breaker ? this.breakerState(provider.name) : 'closed';
  if (state === 'open') { errors.push(new Error(`circuit open for ${provider.name}`)); continue; }
  const maxAttempts = state === 'half-open' ? 1 : this.o.maxRetries + 1;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    attempts++;
    try {
      const text = await this.attempt(provider, prompt);
      b.failures = 0; b.openedAt = null;
      return { text, provider: provider.name, attempts };
    } catch (err) {
      if (!isRetryable(err)) throw err;
      errors.push(err);
      if (this.o.breaker && (state === 'half-open' || ++b.failures >= this.o.breaker.failureThreshold)) {
        b.openedAt = this.o.now();
        break;
      }
      if (attempt === maxAttempts - 1) break;
      const retryAfter = err instanceof HttpError ? err.retryAfterMs : undefined;
      if (retryAfter !== undefined) {
        if (retryAfter > this.o.maxRetryAfterMs) break;
        await this.o.sleep(retryAfter);
      } else {
        await this.o.sleep(this.backoffDelay(attempt));
      }
    }
  }
}
throw new LlmUnavailableError(errors);
```

The timeout wraps each attempt:

```ts
const timer = setTimeout(() => { controller.abort(); reject(new TimeoutError(timeoutMs)); }, timeoutMs);
provider.call(prompt, controller.signal).then(
  (v) => { clearTimeout(timer); resolve(v); },
  (e) => { clearTimeout(timer); reject(e); },
);
```

## Complexity

- **complete:** at most `providers × (maxRetries + 1)` calls. Time is dominated by the network and the sleeps: the worst-case wait per provider is the sum of the backoff delays, bounded by `maxRetries × maxDelayMs` (plus retry-after waits up to `maxRetryAfterMs` each).
- **breakerState:** O(1). **Space:** O(providers) for breaker state, plus O(attempts) for the errors list.

## Common mistakes

1. Retrying every error, including 400 and 401. You pay for failures and hide bugs.
2. Backoff without jitter. All clients retry together and knock the provider over again.
3. Ignoring `retry-after`. The provider is telling you exactly when capacity returns; retrying earlier just earns another 429.
4. A timeout that doesn't abort the request, so you keep paying for responses nobody reads.
5. Forgetting `clearTimeout`, which leaks timers and can keep a Node process alive.
6. Sleeping after the final attempt, which adds latency to a request that has already failed.
7. A breaker that allows many requests while half-open, so a still-broken provider gets flooded the moment the cooldown ends.
8. Losing the original errors. When everything fails, on-call engineers need to see each provider's reason.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| isRetryable | The classification table, including timeouts and plain errors. |
| backoffDelay | Exact doubling, jitter maths and the cap. |
| retries then succeeds | Sleeps use the backoff schedule; `attempts` is counted. |
| non-retryable thrown at once | No wasted calls or sleeps, and the original error survives. |
| gives up with LlmUnavailableError | All errors are kept; no sleep after the last attempt. |
| needs a provider | Constructor validation. |
| waits exactly retry-after | The server's hint wins. |
| retry-after too long | Fall back instead of blocking a user for minutes. |
| timeout aborts the signal | Real cancellation, at exactly `timeoutMs`. |
| timed-out attempt retried | Timeouts are retryable. |
| fast response clears its timer | No leaked timers. |
| fallback | Fresh attempts on the next provider. |
| no fallback on 400 | Bad requests fail loudly. |
| breaker opens and skips | Saves the retry budget during an outage. |
| half-open trial succeeds | Recovery is detected. |
| failed trial re-opens | Exactly one trial; the cooldown restarts. |
| all open | The error explains why nothing was called. |

## How to test

```bash
cd practice/ai
npm test -- 039
npx vitest 039                  # watch mode
npx vitest run 039 -t "L2"      # one level
npm run test:solution -- 039
```

## Follow-up questions to expect

- **"How do you retry a streaming response that fails halfway?"** You can't resume a stream. Either retry from the start and discard the partial output (fine before the first token reaches the user), or show what you have and let the user regenerate. Many teams retry only if no tokens have been sent yet.
- **"Is the fallback model's answer the same quality?"** Often not. Keep prompts tested on both models, log which provider answered, and watch quality metrics per provider. Some features (strict JSON, tool use, long context) may need a fallback of the same capability, or no fallback at all.
- **"Where should the breaker state live with 50 server instances?"** Per-instance state is simple and usually good enough, because each instance learns about an outage within a few failures. Shared state in Redis reacts faster but adds a dependency that can itself fail.
- **"How do you avoid retries making an outage worse?"** Cap the total retry budget (for example, retries may be at most 10% of requests), use jitter, honour `retry-after`, and let the breaker cut traffic. Google's SRE book calls the failure mode "retry amplification".
- **"Is retrying safe for tool-calling agents?"** Retrying the model call is safe because it has no side effects. Retrying a tool that sends an email or charges a card is not, unless the tool uses an idempotency key. Keep the two separate.
