# 03 · Subscription billing with proration

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

This is the billing engine of a SaaS product sold in India and abroad, with monthly plans (Basic ₹299, Pro ₹999, Team ₹2,499), free trials, and mid-cycle plan changes that are prorated by day. `dates.ts` has the calendar helpers (customers have a UTC offset, IST is +330 minutes), `proration.ts` does the share-of-price maths, `invoices.ts` builds invoices and applies account credit, and `billing.ts` is the `SubscriptionService` that subscribes, renews and changes plans.

## Your job
1. Run `npm test -- 03`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 03` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Some tests in `tests/index.test.ts` fail. Start there.

### From customers and support

> **Ticket #881 (priority: high), from finance**
> Customers who signed up on 31 January got their first renewal invoice on 3 March, not at the end of February. Revenue for February is short. Also, a customer who joined on 31 March was renewed on 1 May. People who signed up mid-month seem fine.

> **Ticket #893 (priority: high), from support, with a consumer-forum complaint attached**
> "Your site says 14-day free trial. I signed up on 1 March and was charged ₹299 the moment 14 March started. That's 13 days, not 14." We've had about 40 of these this month. One customer on a 1-day trial says she was charged on the same day she signed up.

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in tests/ or checks/.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands

```bash
npm test -- 03                 # visible tests against your code in src/
npx vitest 03                  # watch mode while you fix
npm run check -- 03            # visible tests + the hidden-style checks
npm run test:solution -- 03    # the reference solution (should be all green)
```

When you're done, read [SOLUTION.md](../answers/03-subscription-proration/SOLUTION.md). It contains spoilers.
