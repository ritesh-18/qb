# 080 · Notification service

**Topic:** LLD, async I/O, user preferences, retries, dedupe, rate limiting · **Asked at:** Swiggy, Zomato, Flipkart, PhonePe, CRED, Amazon, Uber

Build the service every product team calls to "tell the user something": render a template, pick a channel (email, SMS, push), respect the user's preferences and quiet hours, fall back when a channel fails, and protect users from duplicates and spam. Senders, the clock and `sleep` are injected, so tests run instantly. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 080                  # your code
npm run test:solution -- 080     # the reference solution
```

---

## L1 · Send through one channel with templates

```ts
const svc = new NotificationService({ senders: { email, sms, push } }); // each: (to, message) => Promise<void>
svc.addUser({ id: 'u1', email: 'asha@example.com', phone: '+919800000000', pushToken: 'tok-1' });
svc.registerTemplate('otp', { sms: 'Your OTP is {{code}}', email: 'OTP: {{ code }}' });
await svc.send({ userId: 'u1', template: 'otp', channel: 'sms', data: { code: 4821 } });
// { status: 'sent', channel: 'sms', attempts: [{ channel: 'sms', ok: true }], skipped: [] }
// sms('+919800000000', 'Your OTP is 4821') was called
```

- Addresses: `email` → `user.email`, `sms` → `user.phone`, `push` → `user.pushToken`.
- `registerTemplate(name, { email?, sms?, push? })`: one body per channel.
- `render(template, channel, data)`: replace every `{{key}}` (spaces inside the braces allowed) with `String(data[key])`. Throw `TemplateError` (exported) for an unknown template, a template with no body for that channel, or a missing key (the message must name the key).
- `send(request): Promise<SendResult>`
  - Throws (rejects) for an unknown user (`Error` containing `unknown user`) or unknown template (`TemplateError`), before sending anything. A missing data key also rejects with `TemplateError`.
  - If the user has no address for the channel, skip it with reason `'no_address'`. If the template has no body for it, skip with `'no_template'`. A skipped channel never calls its sender.
  - If the sender rejects, record `{ channel, ok: false, error: err.message }`.
  - `SendResult` is `{ status, channel?, attempts, skipped }`. `status` is `'sent'` (with the `channel` that worked) or `'failed'`.

## L2 · Preferences, quiet hours, fallback

- `request.channel` may be an **array**: try channels in that order and stop at the first success. Record every attempt and every skip.
- `setPreferences(userId, { optOut?, quietHours? })` (unknown user → `Error` containing `unknown user`).
  - `optOut: Channel[]`: those channels are skipped with `'opted_out'`. This applies even to critical messages.
  - `quietHours: { start, end }`: hours in UTC, `start` inclusive, `end` exclusive. `{ start: 22, end: 7 }` wraps past midnight (22:00–06:59). The hour is `new Date(now()).getUTCHours()`. During quiet hours, **sms and push** are skipped with `'quiet_hours'`. Email is never blocked by quiet hours.
- `request.priority: 'critical'` ignores quiet hours.
- Constructor option `now?: () => number` (default `Date.now`).
- Checks happen in this order for each channel: opted out, quiet hours, no address, no template.

## L3 · Dedupe, rate limits, retries and a dead-letter queue

Constructor options: `sleep?: (ms) => Promise<void>`, `maxRetries` (default 0), `baseDelayMs` (default 100), `dedupeWindowMs` (default 1 hour), `rateLimit?: { max, windowMs }`.

- **Dedupe:** with `request.dedupeKey`, return `{ status: 'duplicate', attempts: [], skipped: [] }` without sending if the same key was **successfully** sent less than `dedupeWindowMs` ago (a send at time `t` blocks while `t > now - dedupeWindowMs`), or if a send with that key is **in progress right now**. A failed send doesn't use up the key.
- **Rate limit:** with `rateLimit`, a user can receive at most `max` non-critical sent messages in any sliding window of `windowMs`. Over the limit → `{ status: 'rate_limited', attempts: [], skipped: [] }`. Critical messages neither check the limit nor count towards it. Dedupe is checked before the rate limit.
- **Retries:** when a sender fails, retry the **same** channel up to `maxRetries` more times, calling `sleep(baseDelayMs × 2^(retry − 1))` before each retry (100, 200, 400, …). Then fall back to the next channel. Every try is one entry in `attempts`.
- **Dead-letter queue (DLQ):** if a send ends `'failed'` after at least one real attempt, add `{ request, attempts, error, at }` to the DLQ (`error` is the last attempt's error, `at` is `now()`). A send that failed only because every channel was skipped is **not** added: retrying wouldn't help.
- `deadLetters()` returns the DLQ, oldest first. `redriveDeadLetters()` empties the DLQ, sends each request again in order, and returns their results. Ones that fail again go back into the DLQ.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
