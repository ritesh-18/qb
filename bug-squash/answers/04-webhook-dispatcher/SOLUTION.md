# 04 · Webhook dispatcher: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Webhook bugs are about the exact bytes on the wire, the exact time, and the exact count of attempts. Reproduce with precise numbers.
- **Security sense.** Two of the bugs weaken signature checking. The interviewer wants to see that you treat "verification fails" and "verification passes when it shouldn't" as equally serious.
- **Using AI critically.** The signature failures throw from `signing.ts`, which is correct. An assistant that sees only the stack trace will change the wrong file.
- **Explaining fixes.** "Why must you verify the raw body?" and "why does the tolerance check need `Math.abs`?" are standard follow-ups.

What interviewers score: bugs fixed, fixes at the root cause (not weakening security to make tests pass), tests written for the tickets, and how you used and checked the AI.

## Suggested approach for the 45 minutes

1. **(3 min)** `npm test -- 04`. Five failures: one in signing, two in delivery, two in the receiver.
2. **(5 min)** Map the flow: `publish` → `serializeEvent` → `tick` → `attempt` → `signatureHeader` → transport → `classify` → `backoffMs`. On the other side: `handle` → `JSON.parse` → `verifySignature` → `parseSignatureHeader`.
3. **(20 min)** Visible failures. The two receiver failures are one bug.
4. **(12 min)** Tickets. For #3105, write a test where an endpoint has two secrets and a receiver has the first one. For #3112, publish at T0 and tick for the first time two hours later.
5. **(5 min)** `npm run check -- 04`, notes.

## The bugs

| # | Level | Area | File |
| --- | --- | --- | --- |
| 1 | L1 | Old timestamps accepted (replay) | `signing.ts` `verifySignature` |
| 2 | L1 | One attempt too many | `dispatcher.ts` `attempt` |
| 3 | L2 | Receiver verifies re-serialized JSON, not the raw body | `receiver.ts` `handle` |
| 4 | L2 | Permanent 4xx errors are retried | `retry-policy.ts` `classify` |
| 5 | L3 | Only the last `v1` signature is kept | `signing.ts` `parseSignatureHeader` |
| 6 | L3 | Backoff measured from event creation | `dispatcher.ts` `attempt` |

### Bug 1 (L1): old timestamps accepted

- **Symptom:** A request signed 301 seconds ago is accepted. Anyone who captures one webhook can replay it forever.
- **Where:** `signing.ts`, `verifySignature`.
- **Root cause:** The check is `timestamp - nowSec > toleranceSec`. That only rejects timestamps from the **future**. The comment says the window applies "in either direction".
- **Fix:**
  ```diff
  -  if (timestamp - nowSec > toleranceSec) {
  +  if (Math.abs(nowSec - timestamp) > toleranceSec) {
  ```
- **How to find it:** Plug in numbers: timestamp = now − 301. `−301 > 300` is false, so it passes. Inverted or one-sided comparisons are found by evaluating the condition with a value on each side.
- **Good prompt for the AI:** "For timestamp = now − 301 and now + 301 with tolerance 300, what does this condition return? It should reject both."
- **Where AI goes wrong:** It may "fix" it as `nowSec - timestamp > toleranceSec`, which now rejects old requests but accepts requests from far in the future (a forged timestamp an hour ahead stays valid for an hour). The checks test both directions.

### Bug 2 (L1): one attempt too many

- **Symptom:** With `maxAttempts: 3` the endpoint is called 4 times.
- **Where:** `dispatcher.ts`, `attempt`.
- **Root cause:** `attempts` is incremented **before** the check, so after the 3rd attempt it's already 3. `> maxAttempts` lets a 4th one through.
- **Fix:**
  ```diff
  -    if (outcome === 'fail' || d.attempts > this.maxAttempts) {
  +    if (outcome === 'fail' || d.attempts >= this.maxAttempts) {
  ```
- **How to find it:** Count: write down `attempts` after each call. The option is documented as "total attempts, including the first".
- **Good prompt for the AI:** "`maxAttempts` means total attempts including the first. `attempts` is incremented before this check. Is the comparison right?"
- **Where AI goes wrong:** It may move `d.attempts++` to after the check. That changes the number passed to `backoffMs` and so changes every delay. The one-character fix is safer.

### Bug 3 (L2): receiver verifies re-serialized JSON, not the raw body

- **Symptom:** Events with ₹ or Hindi text, and bodies formatted with spaces, fail with 401 "no matching signature". Plain ASCII events from our own dispatcher pass.
- **Where:** The error is thrown in `signing.ts`, which is correct. The cause is `receiver.ts`, `handle`.
- **Root cause:** The receiver parses the body and then verifies `JSON.stringify(event)` instead of `req.body`. A signature covers exact bytes. Our dispatcher escapes non-ASCII (`₹` becomes `\u20b9`), and `JSON.stringify` doesn't, so the bytes differ. Any other formatting difference (spaces, key order, `1.0` vs `1`) breaks it the same way.
- **Fix:**
  ```diff
  -      verifySignature(header, this.secret, JSON.stringify(event), Math.floor(this.now() / 1000), this.toleranceSec);
  +      verifySignature(header, this.secret, req.body, Math.floor(this.now() / 1000), this.toleranceSec);
  ```
  Even better, verify before you parse, so you never act on unverified input. That's a bigger move, so mention it rather than doing it in the round.
- **How to find it:** Log the string being verified next to `req.body`. They're visibly different for the Hindi event. The test named "verifies the body exactly as it was received" is a strong hint.
- **Good prompt for the AI:** "The receiver fails to verify bodies that contain non-ASCII or extra spaces. Here's `handle` and `verifySignature`. Which exact string is passed to the HMAC, and is it the same bytes the sender signed?"
- **Where AI goes wrong (this is the AI trap in this question):** Given the failing Hindi test and the stack trace, assistants usually suggest (a) removing the unicode escaping in `serializeEvent`, or (b) "canonical JSON" with sorted keys on both sides. Option (a) makes the Hindi test pass but the "spaces" test still fails, and it breaks every merchant already verifying our escaped bytes. Option (b) is a protocol change. The real bug is one argument in the receiver.

### Bug 4 (L2): permanent 4xx errors are retried

- **Symptom:** An endpoint that returns 410 Gone is called again and again.
- **Where:** The dispatcher test fails, but the decision is made in `retry-policy.ts`, `classify`.
- **Root cause:** `status >= 400` is treated as retryable. Most 4xx errors mean "your request is wrong and will stay wrong". Only 408, 425 and 429 mean "try later". The `RETRYABLE_4XX` set exists but is never reached.
- **Fix:**
  ```diff
  -  if (status >= 400 || status === 0) return 'retry';
  +  if (status >= 500 || status === 0) return 'retry';
  ```
- **How to find it:** `dl.lastStatus` is 410 and `status` is still pending. Read `classify` with 410: it returns at the first `if`, and the `RETRYABLE_4XX` line below is dead code. Dead code next to a bug is a useful clue.
- **Good prompt for the AI:** "Which HTTP statuses should a webhook sender retry, and does `classify` match? Walk 410, 429 and 503 through it."
- **Where AI goes wrong:** It may add `if (status === 410) return 'fail'` at the top. That passes the test but still retries 400, 401, 404 and 422.

### Bug 5 (L3): only the last `v1` signature is kept

- **Symptom (ticket #3105):** During a secret rotation, receivers on the new secret reject everything.
- **Where:** `signing.ts`, `parseSignatureHeader`.
- **Root cause:** The header has two `v1=` fields (newest secret first). The parser stores each key with `fields.set(key, [value])`, so the second `v1` overwrites the first. Only the old secret's signature survives.
- **Fix:**
  ```diff
  -    fields.set(key, [value]);
  +    fields.set(key, [...(fields.get(key) ?? []), value]);
  ```
- **How to find it:** The ticket says "new secret fails, old secret works". Build a header with `signatureHeader(['new', 'old'], ...)` and print `parseSignatureHeader(h).signatures.length`. It's 1.
- **Good prompt for the AI:** "A header can contain several `v1=` values. Does `parseSignatureHeader` keep all of them? Show me its output for `t=1,v1=a,v1=b`."
- **Where AI goes wrong:** It may suggest the receiver should accept a list of secrets. That's a useful feature for merchants, but it doesn't fix the parser: a merchant with one (new) secret still fails.

### Bug 6 (L3): backoff measured from event creation

- **Symptom (ticket #3112):** After a backlog replay, a delivery is attempted on every tick and dead-lettered within about 80 seconds.
- **Where:** `dispatcher.ts`, `attempt`.
- **Root cause:** `nextAttemptAt = d.createdAt + backoff`. When the first attempt happens two hours after creation, `createdAt + 30 s`, `createdAt + 60 s` and so on are all in the past, so every tick retries immediately. Backoff must be counted from now.
- **Fix:**
  ```diff
  -    d.nextAttemptAt = d.createdAt + backoffMs(d.attempts, this.rng);
  +    d.nextAttemptAt = now + backoffMs(d.attempts, this.rng);
  ```
- **How to find it:** In normal operation the first attempt happens at creation time, so `createdAt ≈ now` and the bug is invisible. The ticket's key detail is "after a backlog". Write a test that publishes at T0 and ticks first at T0 + 2 h, then check `nextAttemptAt > now`.
- **Good prompt for the AI:** "If a delivery was created two hours ago and fails now, when is the next attempt scheduled? Is that in the future?"
- **Where AI goes wrong:** It may suggest raising `maxAttempts` or the base delay. Both make the symptom rarer and leave the bug.

## Regression tests to write

```ts
it('keeps both signatures during secret rotation', () => {
  const h = signatureHeader(['new', 'old'], 1_700_000_000, '{}');
  expect(parseSignatureHeader(h).signatures).toHaveLength(2);
  expect(() => verifySignature(h, 'new', '{}', 1_700_000_000)).not.toThrow();
});

it('schedules the next attempt in the future even when the first attempt is late', async () => {
  let clock = T0;
  const { transport } = scriptedTransport([], 503);
  const d = new Dispatcher(transport, { now: () => clock });
  d.addEndpoint(endpoint('shop'));
  const [dl] = d.publish(event('evt_1'));
  clock = T0 + 2 * 3_600_000;
  await d.tick();
  expect(dl!.nextAttemptAt).toBeGreaterThan(clock);
});
```

## Using AI well in this round

1. **Paste both sides.** For signature bugs, give the AI the signing code **and** the receiver. The stack trace points at the wrong file.
2. **Never accept a fix that weakens security** to make a test pass: removing the timestamp check, comparing with `==`, or skipping verification for some bodies.
3. **Ask for the exact bytes.** "What string goes into the HMAC on each side?" beats "why doesn't it verify?"
4. **Ask it to list the HTTP statuses** a webhook sender should retry, then compare with the code yourself.
5. **Check every comparison with values on both sides** of the boundary. Assistants often flip a one-sided check to the other side.
6. **Run the whole suite after each fix**, and check no test file changed.
7. **Keep a fix log.**

## How to test

```bash
npm test -- 04                 # visible tests (5 fail at the start)
npx vitest 04                  # watch mode
npm run check -- 04            # visible tests + checks for the tickets
npm run test:solution -- 04    # reference solution
npm run check:solution -- 04   # reference solution with checks
```

## What interviewers ask afterwards

- **"Why use `timingSafeEqual` rather than `===`?"** `===` stops at the first different character, so response time leaks how many leading characters of a guess are right. An attacker can then guess a valid signature one character at a time. This code already does it right; checking for it is a good habit in any signature review.
- **"Why sign a timestamp at all?"** Without it, a captured request is valid forever (replay). With it, a captured request is only valid for the tolerance window, and receivers can also store event ids to drop repeats inside that window.
- **"Webhooks are at-least-once. What must merchants do?"** Make handlers idempotent: store the event id and skip repeats. The reference receiver does this.
- **"How would you run this at scale?"** A durable queue (SQS, Kafka, a Postgres table with `SKIP LOCKED`), workers per endpoint with concurrency limits, a circuit breaker that pauses an endpoint after many failures, and alerting on dead-letter growth.
- **"How do you stop bug 5 next time?"** A test for every documented protocol feature (rotation is in the docs), and a parser test with repeated keys. Property tests that round-trip `signatureHeader` → `parseSignatureHeader` for 1 to 3 secrets would also catch it.
