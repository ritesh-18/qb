# 04 · Webhook dispatcher

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

This is the webhook system of a payments gateway: when a payment is captured or refunded, merchants get an HTTPS POST signed with HMAC-SHA256. `events.ts` has the types and the wire format, `signing.ts` signs and verifies (`t=<timestamp>,v1=<signature>` headers, like Stripe and Razorpay), `retry-policy.ts` decides what to retry and how long to wait, `dispatcher.ts` queues and sends deliveries, and `receiver.ts` is the reference receiver we ship in our merchant SDK. `tests/helpers.ts` has a fake HTTP transport.

## Your job
1. Run `npm test -- 04`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 04` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Some tests in `tests/index.test.ts` fail. Start there.

### From customers and support

> **Ticket #3105 (priority: urgent), from a merchant's CTO**
> On Monday we rotated our webhook secret using your dashboard. Your docs say that for 24 hours every webhook is signed with both the new and the old secret. We deployed the new secret straight away, and since then every webhook fails verification in your SDK with "no matching signature". Our staging environment, which still has the old secret, is fine. We've had to switch verification off in production, which we really don't want.

> **Ticket #3112 (priority: high), from the on-call engineer**
> After yesterday's incident the dispatcher was down for about two hours. When it came back it replayed the backlog. Several merchants had a short blip (one of them was mid-deploy for about 10 minutes), and their deliveries went straight to the dead-letter queue. Looking at the logs, those deliveries were attempted 8 times in about 80 seconds. Normally retries are spread out over an hour or more.

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in tests/ or checks/.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands

```bash
npm test -- 04                 # visible tests against your code in src/
npx vitest 04                  # watch mode while you fix
npm run check -- 04            # visible tests + the hidden-style checks
npm run test:solution -- 04    # the reference solution (should be all green)
```

When you're done, read [SOLUTION.md](../answers/04-webhook-dispatcher/SOLUTION.md). It contains spoilers.
