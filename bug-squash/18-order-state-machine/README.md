# 18 · Order lifecycle service

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

This is the order service of a small Indian D2C tea brand. Orders move through a lifecycle (created, paid, shipped, delivered, cancelled, refunded), money is kept in paise, every change emits an event, and payment and courier providers call us with webhooks. `src/states.ts` defines the allowed transitions, `src/pricing.ts` computes totals, `src/store.ts` is an in-memory stand-in for the database, `src/events.ts` is the event bus, and `src/service.ts` holds the business logic.

## Your job
1. Run `npm test -- 18`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 18` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Some tests in `tests/index.test.ts` fail. Start there.

### From customers and support

> **Ticket #2231 (Finance, urgent):** "Reconciliation found ₹18,450 refunded last month on orders that were never paid. Example: ORD-5512 was a ₹499 order, cancelled by the customer before payment. Support clicked 'Refund' on it by mistake and the refund went through. Shouldn't the system have blocked that?"

> **Ticket #2240 (Customer, via WhatsApp support):** "I paid ₹249 for masala chai, the app said 'Payment failed, please try again', so I paid again. Now I've been charged twice!" Engineering note: this started on the day the SMS provider had an outage. The first payment did go through; the order shows `paid`.

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in `tests/` or `checks/`.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands
```bash
npm test -- 18                 # visible tests against your code in src/
npx vitest 18                  # watch mode while you work
npm run check -- 18            # visible tests + hidden-style checks
npm run test:solution -- 18    # the same tests against the reference solution
```

When you're done, read [SOLUTION.md](../answers/18-order-state-machine/SOLUTION.md). It contains spoilers.
