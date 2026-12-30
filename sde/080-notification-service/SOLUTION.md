# 080 · Notification service: Solution and analysis

## Why interviewers ask this

- **Every company has one, and it's always messier than it looks.** OTPs, order updates, marketing, security alerts: they all go through a notification service. Interviewers like it because the happy path is trivial, and all the real work is in the rules around it.
- **It tests how you deal with unreliable dependencies.** Email providers throttle, SMS gateways time out, push tokens expire. The interviewer wants retries with backoff, fallback to another channel, and somewhere for failed messages to go (a dead-letter queue) instead of silently losing them.
- **It tests user-facing judgement.** Sending the same "order shipped" twice, waking someone at 3 a.m. with a promotion, or sending 20 messages in an hour all cause uninstalls and complaints. Dedupe, quiet hours and rate limits are product requirements, not optional extras.

**At SDE-2 level, they expect you to:** keep delivery logic, preference rules and protections (dedupe, rate limits) clearly separated, write async code with injected dependencies so it's testable, and discuss how the service scales with queues and per-channel workers.

## The key idea

### A pipeline of decisions

```
 send(request)
   │ unknown user / template? ───────────────► throw (caller bug)
   │ dedupe key sent recently or in flight? ─► 'duplicate'
   │ over the user's rate limit? ────────────► 'rate_limited'
   ▼
 for each channel in order:
   opted out? quiet hours? no address? no template?  → skip (with a reason)
   render → try sender → retry with backoff → success? → 'sent'
   ▼
 nothing worked → 'failed' (+ DLQ if something was really tried)
```

Each step returns a clear result with a reason. When a user says "I never got my OTP", support can see exactly which channel was skipped and why.

### Throw for caller bugs, return results for delivery problems

A missing template variable is a bug in the calling code: retrying won't fix it, so `send` throws. A provider timeout is a normal, expected failure: it's recorded as an attempt, retried, and reported in the result. Mixing these up gives you either crashing callers or silently broken templates.

### Dedupe needs an "in flight" state

Checking "was this key sent?" isn't enough. Two identical requests that arrive together both see "not sent yet" and both send. Marking the key **in flight** before the first `await` closes that gap:

```
 request A: check key → not sent → mark in flight → await sender …
 request B: check key → in flight → 'duplicate'
 request A: … success → record sent time, clear in flight
```

If A fails, the key is cleared and never recorded, so a later retry can still go through.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Templates, one channel | Injected senders. Render with a regex and strict missing-key errors. Skips and attempts recorded separately. |
| L2 | Fallback, opt-out, quiet hours | Channel list tried in order. Quiet hours computed from an injected clock, handling windows that wrap midnight. Critical priority skips quiet hours only. |
| L3 | Dedupe, rate limit, retries, DLQ | Dedupe with in-flight marking. Sliding-window rate limit per user. Exponential backoff via injected `sleep`. DLQ only when a retry could help. |

### Why critical messages bypass quiet hours but not opt-out

An OTP or a fraud alert at 2 a.m. is something the user wants. But opting out of a channel (for example, SMS) can be a legal or regulatory choice, such as India's DND registry for SMS. So "critical" relaxes the comfort rule (quiet hours) and keeps the consent rule (opt-out). Critical messages also don't use up the rate limit, so a burst of marketing can never block an OTP.

### Why the DLQ skips "all channels skipped"

If a user has opted out of everything, or has no phone number, retrying in an hour gives the same answer. Putting that in the DLQ just fills it with noise and hides the messages that really need attention. The DLQ is for "it should have worked and didn't".

### Backoff: why exponential

Retrying immediately against a provider that's overloaded makes the overload worse. Doubling the wait (100, 200, 400 ms) gives it time to recover. Production systems also add random jitter so thousands of clients don't retry at the same instant (see question 012).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
render(template: string, channel: Channel, data = {}): string {
  const body = this.templates.get(template)?.[channel];
  ...
  return body.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => {
    if (!(key in data)) throw new TemplateError(`missing value for {{${key}}} in ${template}`);
    return String(data[key]);
  });
}
```

```ts
for (const channel of channels) {
  const address = user[ADDRESS[channel]];
  if (prefs?.optOut?.includes(channel)) skipped.push({ channel, reason: 'opted_out' });
  else if (channel !== 'email' && !critical && this.inQuietHours(user.id)) skipped.push({ channel, reason: 'quiet_hours' });
  else if (!address) skipped.push({ channel, reason: 'no_address' });
  else if (set[channel] === undefined) skipped.push({ channel, reason: 'no_template' });
  else {
    const message = this.render(req.template, channel, req.data);
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      if (attempt > 0) await this.sleep(this.baseDelayMs * 2 ** (attempt - 1));
      try {
        await this.senders[channel](address, message);
        attempts.push({ channel, ok: true });
        return { status: 'sent', channel, attempts, skipped };
      } catch (err) {
        attempts.push({ channel, ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    }
  }
}
```

```ts
private inQuietHours(userId: string): boolean {
  const q = this.prefs.get(userId)?.quietHours;
  if (!q) return false;
  const hour = new Date(this.now()).getUTCHours();
  return q.start <= q.end ? hour >= q.start && hour < q.end : hour >= q.start || hour < q.end;
}
```

## Complexity

Let C be channels in a request and R = `maxRetries`.

| Operation | Time | Notes |
| --- | --- | --- |
| `render` | O(template length) | |
| `send` | O(C × (R + 1)) sender calls | Plus O(recent sends) to trim the rate-limit window. |
| `redriveDeadLetters` | O(DLQ size × send) | |
| Space | O(users + templates + dedupe keys + recent send times + DLQ) | Dedupe keys should expire; see follow-ups. |

## Common mistakes

1. **Swallowing template errors** and sending "Your OTP is {{code}}" to real users.
2. **Retrying with no delay**, or retrying forever.
3. **Checking dedupe without an in-flight state**, so two concurrent requests both send.
4. **Recording the dedupe key before the send succeeds**, so a failed message can never be retried.
5. **Quiet hours that don't wrap midnight**: `hour >= 22 && hour < 7` is never true.
6. **Using server local time** instead of a defined time zone. (Real systems use the user's own time zone; this exercise uses UTC to keep tests simple.)
7. **Letting marketing messages use up the rate limit that OTPs need.**
8. **Putting un-retryable failures in the DLQ**, burying the real problems.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| renders and sends to the right address | The basic contract and address mapping. |
| render spaces and missing values | Strict templates (mistake 1). |
| skips for no address or no template | Senders aren't called; reasons are reported. |
| sender error is a failed attempt | Error capture. |
| unknown user/template, missing data | Caller bugs reject before anything is sent. |
| fallback to the next channel | Order, stop at first success. |
| opt-out | Skipped with a reason. |
| quiet hours wrap midnight, end exclusive | Mistake 5 and the boundary. |
| critical ignores quiet hours, not opt-out | Priority rules. |
| dedupe window and concurrent duplicates | Mistake 3 and the window boundary. |
| failed send doesn't burn the key | Mistake 4. |
| rate limit | Sliding window, per user, critical bypass (mistake 7). |
| retries with backoff then fallback | Exact delays via injected `sleep` (mistake 2). |
| DLQ and redrive | Only retryable failures (mistake 8), and redrive empties and re-sends. |

## How to test

```bash
cd practice/sde
npm test -- 080
npx vitest 080                  # watch mode
npx vitest run 080 -t "L2"      # one level
npm run test:solution -- 080
```

## Follow-up questions to expect

- **"How does this scale to millions of notifications an hour?"** The API only validates and enqueues (Kafka, SQS, RabbitMQ), then returns. Separate worker pools per channel read from their own queues, so a slow email provider can't block SMS. Workers scale on queue depth. The DLQ is a real queue with alerts on its size.
- **"How do you dedupe across many workers?"** Use a shared store with an atomic "set if not exists" and a TTL: Redis `SET key value NX EX 3600`. Setting it before sending gives you the in-flight behaviour. Delete it if the send fails, or let a shorter in-flight TTL expire it if the worker crashes.
- **"How do you rate limit across servers?"** A Redis sorted set per user (timestamps as scores; remove old ones, count, add) inside a Lua script so it's atomic, or a token bucket. Keep separate budgets per category, for example transactional vs marketing (see the rate-limiter questions in this track).
- **"How do you know a message was actually delivered?"** "Sent to the provider" isn't "delivered to the phone". Providers send delivery receipts by webhook (delivered, bounced, failed). Store a message id, update its status from those webhooks (idempotently, as in question 079), and use the data to switch providers or stop sending to bad addresses.
- **"Templates are edited by the marketing team."** Store them in a database with versions and per-language variants, validate the variables when they're saved, preview before publishing, and record the template version on each message so you can tell what a user actually received.
