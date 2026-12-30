# 20 · Analytics aggregator

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

This module powers the weekly dashboard of a food-delivery app in India. Raw app events are cleaned, grouped into IST business days, and turned into daily numbers (events, unique users, latency mean, p50 and p95) and a weekly summary. `src/ingest.ts` cleans raw events, `src/time.ts` handles days and the IST offset, `src/stats.ts` has mean and percentile, `src/aggregate.ts` builds the daily buckets, and `src/summary.ts` combines them and exports CSV.

## Your job
1. Run `npm test -- 20`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 20` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Some tests in `tests/index.test.ts` fail. Start there.

### From customers and support

> **Ticket #3307 (Growth team):** "The weekly dashboard says we had 12,40,000 unique users last week. Our total registered user base is about 8,00,000. The daily unique-user numbers look believable, it's only the weekly total that's off."

> **Ticket #3315 (SRE):** "Weekly average latency on the dashboard was 142 ms for the Diwali week. Our APM tool says 455 ms. The sale day had about 10x the normal traffic and was slow; the other days were quiet and fast. The daily numbers on the dashboard match APM, the weekly one doesn't."

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in `tests/` or `checks/`.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands
```bash
npm test -- 20                 # visible tests against your code in src/
npx vitest 20                  # watch mode while you work
npm run check -- 20            # visible tests + hidden-style checks
npm run test:solution -- 20    # the same tests against the reference solution
```

When you're done, read [SOLUTION.md](../answers/20-analytics-aggregator/SOLUTION.md). It contains spoilers.
