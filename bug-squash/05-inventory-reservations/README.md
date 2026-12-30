# 05 · Inventory reservations

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

This is the stock-holding service of an e-commerce site during a big sale. When a shopper starts checkout, their units are held for 10 minutes. Paying confirms the hold; abandoning the cart releases it, or the sweeper expires it. `store.ts` is an async stand-in for the stock table (each call yields, like a real database round trip), `lock.ts` is a per-key mutex, `errors.ts` has the error types, and `reservations.ts` is the `ReservationService` with reserve, cart reserve, confirm, release and the expiry sweeper.

## Your job
1. Run `npm test -- 05`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 05` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Some tests in `tests/index.test.ts` fail. Start there.

### From customers and support

> **Ticket #7720 (priority: high), from the sale operations team**
> Flash-sale fairness complaint. The hold on a sale item is 10 minutes, and the product page shows "sold out" while units are held. A shopper on social media posted a screenshot of completing checkout 14 minutes after adding the item to the cart, while their friend was shown "sold out" during those extra 4 minutes. The sweeper runs every 5 minutes, if that matters. The rule is that once a hold has run out, it can't be used.

> **Ticket #7734 (priority: high), from the payments team**
> Some orders fail at the payment step with `reservation res_41 is released`. In every case we've looked at, the cart had an item that was out of stock, but checkout still said "Items reserved, continue to payment". Shoppers are annoyed because they find out only after entering their card details.

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in tests/ or checks/.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands

```bash
npm test -- 05                 # visible tests against your code in src/
npx vitest 05                  # watch mode while you fix
npm run check -- 05            # visible tests + the hidden-style checks
npm run test:solution -- 05    # the reference solution (should be all green)
```

When you're done, read [SOLUTION.md](../answers/05-inventory-reservations/SOLUTION.md). It contains spoilers.
