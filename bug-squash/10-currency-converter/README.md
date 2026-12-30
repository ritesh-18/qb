# 10 · Currency conversion service

**Round:** Bug Squash (AI-assisted debugging) · **Time box:** 45 to 60 minutes · **AI tools:** allowed

The checkout of a cross-border shop shows prices in the buyer's currency. Amounts are stored as integer minor units (cents, paise, yen, fils). Exchange rates come from a provider as a table against USD and are cached for an hour. `src/converter.ts` converts amounts and totals baskets. `src/rates.ts` caches the rate table and works out direct, inverse and cross rates. `src/money.ts` has the `Money` type, banker's rounding and formatting. `src/currencies.ts` knows how many decimals each currency has.

## Your job
1. Run `npm test -- 10`. Some tests fail. Make them pass by fixing the code. Don't change the tests.
2. Read the bug reports below. Some have no test. Write a failing test for each one first, then fix it.
3. When you think you're done, run `npm run check -- 10` for the hidden-style checks.
4. Write a one-line note per bug: what was wrong and why.

## Bug reports

### From the test suite
Some tests in `tests/index.test.ts` fail. Start there.

### From customers and support

> **Ticket #7702 (finance)**
> "Checkout prices in EUR haven't changed since the deploy on Monday morning. The provider's dashboard shows EUR moving every hour, and the cache is supposed to refresh hourly. Restarting a pod fixes it for that pod, until the next day. Also: on Monday the provider had a two-minute outage right after deploy, and one pod has returned errors for every conversion ever since."

> **Ticket #7719 (customer in London, buying from our EU catalogue)**
> "I'm paying in pounds for items priced in euros, and the GBP prices are far too high. A €100 jacket came to £115 on your site, but €100 is about £87 today. Paying in dollars or euros looks right. It's only pounds to euros (and my friend says yen to rupees) that are off."

## Rules of the round
- Use AI as much as you like, but you must be able to explain every change.
- Don't edit files in `tests/` or `checks/`.
- Smallest correct fix wins. Don't rewrite whole files.

## Commands

```bash
npm test -- 10               # visible tests against src/
npx vitest 10                # watch mode while you work
npm run check -- 10          # visible tests + hidden-style checks against src/
npm run test:solution -- 10  # the same tests against the reference solution
```

When you're done, read [SOLUTION.md](../answers/10-currency-converter/SOLUTION.md). It contains spoilers.
