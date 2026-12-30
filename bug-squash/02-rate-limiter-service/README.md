# 02 · API rate limiter service

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

This is the rate-limit middleware in front of a public API, like the one a food-delivery or travel platform gives partners. Each API key is on a tier (free, pro, enterprise) with its own limit. `tiers.ts` maps keys to tiers, `sliding-window.ts` is a sliding-window-log limiter, `headers.ts` builds the `X-RateLimit-*` and `Retry-After` headers, and `service.ts` ties them together, returns 200/401/429, and runs a background sweep that forgets idle keys.

## Your job
1. Run `npm test -- 02`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 02` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Some tests in `tests/index.test.ts` fail. Start there.

### From customers and support

> **Ticket #2210, from a partner's engineering team**
> Our order-sync job hit the rate limit at 09:00 and has been getting 429 on every request since then. It's now 09:40. The job retries every few hundred milliseconds when it gets a 429 (we know, we're fixing that too), but surely it should get back in after a minute? Restarting the job doesn't help. If we stop it for a full minute and start again, it works.

> **Ticket #2231, from the SDK team**
> Our SDK waits for exactly the `Retry-After` value before retrying. Users say it's far too cautious: when they send a burst early in the minute and then one more request near the end, the SDK sleeps for almost a full minute instead of a few seconds. We checked and the SDK reads the header correctly.

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in tests/ or checks/.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands

```bash
npm test -- 02                 # visible tests against your code in src/
npx vitest 02                  # watch mode while you fix
npm run check -- 02            # visible tests + the hidden-style checks
npm run test:solution -- 02    # the reference solution (should be all green)
```

When you're done, read [SOLUTION.md](../answers/02-rate-limiter-service/SOLUTION.md). It contains spoilers.
