# 01 · Payments ledger

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

This is the money core of a small payments platform, the kind a UPI or card-payments startup runs. All amounts are integer **paise**. `money.ts` parses and validates amounts, `ledger.ts` is a double-entry ledger (every transaction's legs sum to zero), `charges.ts` is a stand-in for the charges table, and `payments.ts` has the business operations: top-up, charge, refund and transfer.

## Your job
1. Run `npm test -- 01`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 01` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Some tests in `tests/index.test.ts` fail. Start there.

### From customers and support

> **Ticket #4471 (priority: high), from the merchant success team**
> Kitab Ghar says a customer was charged twice for the same order (₹250 each, two minutes apart). The customer's app timed out on the first attempt and retried. The app sends an `Idempotency-Key` header on every payment request and we've confirmed the retry used the same key. This has happened to at least three merchants this week.

> **Ticket #4478 (priority: medium), from support**
> A merchant refunded the full ₹500 for an order, but the dashboard still shows the charge as "Partially refunded". When they refund in two parts that add up to the full amount, it also stays "Partially refunded". The customer did get all their money back, so finance thinks the money side is fine.

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in tests/ or checks/.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands

```bash
npm test -- 01                 # visible tests against your code in src/
npx vitest 01                  # watch mode while you fix
npm run check -- 01            # visible tests + the hidden-style checks
npm run test:solution -- 01    # the reference solution (should be all green)
```

When you're done, read [SOLUTION.md](../answers/01-payments-ledger/SOLUTION.md). It contains spoilers.
