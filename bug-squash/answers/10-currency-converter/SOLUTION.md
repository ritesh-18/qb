# 10 · Currency conversion service: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Money bugs are about units and rounding. You need to check *what each number means* (major or minor units, which direction a rate goes, how many decimals) at every step.
- **Reading unfamiliar code fast.** Four short files. The data flows `converter.ts` → `rates.ts` and `currencies.ts` → `money.ts`.
- **Using AI critically.** Assistants are very good at suggesting `toFixed`, `Math.round` and "use a decimal library". Some of that is right, much of it moves the bug instead of fixing it.
- **Explaining fixes.** Expect "why integer minor units?", "why banker's rounding?" and "why not round the rate?".

Interviewers score: number of bugs fixed, quality of fixes, whether you wrote tests for the tickets, and how you used the AI.

## Suggested approach for the 45 minutes

1. **0 to 5 min.** `npm test -- 10`. Four failures: rounding, KWD formatting, yen, large EUR amount.
2. **5 to 10 min.** Read `quote()` in `converter.ts` and `getRate()` in `rates.ts`. Note the three rate cases: from the base, into the base, and cross.
3. **10 to 30 min.** Fix the failures one at a time. For each, work out the expected number by hand first.
4. **30 to 45 min.** Ticket #7702 has two symptoms (never refreshes, stuck after an outage) with one cause. Ticket #7719 is the cross-rate case.
5. **Last 5 min.** `npm run check -- 10`, then notes.

## The bugs

| # | Level | File | Short name |
| --- | --- | --- | --- |
| 1 | L1 | money.ts | Ties round up instead of to even |
| 2 | L1 | money.ts | Formatting always uses 2 decimals |
| 3 | L2 | currencies.ts | `\|\| 2` turns JPY's 0 decimals into 2 |
| 4 | L2 | rates.ts | Inverse rate rounded before use |
| 5 | L3 | rates.ts | Refresh promise never cleared |
| 6 | L3 | rates.ts | Cross rate upside down |

### Bug 1 (L1): Ties round up instead of to even

- **Symptom:** `roundHalfEven(2.5)` returns 3, `roundHalfEven(0.5)` returns 1.
- **Where:** `src/money.ts`, `roundHalfEven`, the tie branch.
- **Root cause:** for an exact half, the function must pick the even neighbour. It always returns `floor + 1`, which is "round half up". Over thousands of transactions, half-up adds a small upward bias, and the totals stop matching the provider's settlement report, which uses banker's rounding.
- **Fix:**
  ```diff
  -  return floor + 1;
  +  return floor % 2 === 0 ? floor : floor + 1;
  ```
- **How to find it:** the doc comment gives the examples (0.5 → 0, 1.5 → 2, 2.5 → 2). Run them.
- **Good prompt for the AI:** "Check `roundHalfEven` against its doc comment for 0.5, 1.5, 2.5 and -2.5. Which branch handles exact halves?"
- **Where AI goes wrong:** it may replace the function with `Math.round(value)` (that's half up, and rounds -2.5 to -2 but 2.5 to 3), or with `Number(value.toFixed(0))` (also not half-even, and float-dependent). Keep the epsilon logic. It's there because `12.5` from a float calculation can really be `12.499999999`.

### Bug 2 (L1): Formatting always uses 2 decimals

- **Symptom:** `1234` fils of Kuwaiti dinar is shown as `1.23 KWD` instead of `1.234 KWD`.
- **Where:** `src/money.ts`, `formatMoney`.
- **Root cause:** the amount is divided by the right power of ten, but then `toFixed(2)` is hardcoded. KWD and BHD have 3 decimals. JPY has 0.
- **Fix:**
  ```diff
  -  const major = (Math.abs(amount.minor) / 10 ** decimals).toFixed(2);
  +  const major = (Math.abs(amount.minor) / 10 ** decimals).toFixed(decimals);
  ```
- **How to find it:** the code computes `decimals` and then doesn't use it in one of the two places it should. Look for hardcoded 2s and 100s in money code.
- **Good prompt for the AI:** "Search this file for hardcoded assumptions that a currency has 2 decimals."
- **Where AI goes wrong:** it may suggest `Intl.NumberFormat` with `style: 'currency'`. That's a good idea for display, but it's a rewrite, it changes the output format, and the tests expect `1.234 KWD`. Mention it as a follow-up.

### Bug 3 (L2): `|| 2` turns JPY's 0 decimals into 2

- **Symptom:** $100 converts to ¥1,500,000 instead of ¥15,000. That's 100 times too much.
- **Where:** `src/currencies.ts`, `decimalsFor`. The symptom appears in `converter.ts`.
- **Root cause:** `MINOR_UNITS[code] || 2` uses `||`, which replaces *any* falsy value. JPY's minor units are `0`, which is falsy, so it becomes 2. The fallback was only meant for `undefined` (which can't even happen after `assertSupported`).
- **Fix:**
  ```diff
  -  return MINOR_UNITS[code] || 2;
  +  return MINOR_UNITS[code] ?? 2;
  ```
- **How to find it:** "100 times" is a units clue. 100 = 10^2. So some currency is being treated as having 2 decimals more than it does. Print `decimalsFor('JPY')`.
- **Good prompt for the AI:** "$100 becomes ¥1,500,000 instead of ¥15,000. Which value is 100 times too large, and where does the number of decimals for JPY come from?"
- **Where AI goes wrong (the trap in this question):** shown only `converter.ts` and the failing test, assistants often add a special case: `if (to === 'JPY') exact = exact / 100`, or a `ZERO_DECIMAL = ['JPY', 'KRW']` list in the converter. That passes the test and leaves `formatMoney` and every other caller of `decimalsFor` wrong, and it duplicates the table. The bug is one character in a shared helper.

### Bug 4 (L2): Inverse rate rounded before use

- **Symptom:** €1,000,000.00 converts to $1,087,000.00 instead of $1,086,956.52. Off by $43.48.
- **Where:** `src/rates.ts`, `getRate`, the "into the base currency" case. The symptom appears in `converter.ts`.
- **Root cause:** the provider gives USD → EUR (0.92). For EUR → USD the code inverts it (1.0869565...) and then calls `roundRate`, which rounds to 4 decimals (1.087). The result is rounded again at the end. Rounding an intermediate value loses precision, and multiplying by a large amount magnifies the error. `roundRate` is documented as "for display only".
- **Fix:**
  ```diff
  -    if (to === table.base) return roundRate(1 / this.baseRate(table, from));
  +    if (to === table.base) return 1 / this.baseRate(table, from);
  ```
- **How to find it:** small amounts look fine, so test a large one. Then compute the rate by hand (1 / 0.92) and compare it with what `getRate('EUR', 'USD')` returns.
- **Good prompt for the AI:** "List every place a number is rounded between the input amount and the output amount in `convert`. Which roundings are on intermediate values?"
- **Where AI goes wrong:** it may suggest a decimal library (big.js, decimal.js), or rounding the rate to *more* decimals (8 instead of 4). The library is a big change for a one-line bug. More decimals makes the error smaller but keeps it. The rule is: round once, at the end, to the target's minor units.

### Bug 5 (L3): Refresh promise never cleared

- **Ticket:** #7702, rates frozen since deploy; one pod failing every conversion since a two-minute outage.
- **Where:** `src/rates.ts`, `RateService.table`.
- **Root cause:** `refreshing ??= this.load()` stores the refresh promise so concurrent callers share it, which is good. But nothing clears it. After the first load, `refreshing` holds that resolved promise forever. When the TTL passes, `??=` sees it's already set and returns the *old* rates. If the first load *failed*, it returns the same rejected promise on every call. Both symptoms in the ticket, one cause.
- **Fix:**
  ```diff
  -    this.refreshing ??= this.load();
  +    this.refreshing ??= this.load().finally(() => {
  +      this.refreshing = undefined;
  +    });
  ```
- **How to find it:** "restart fixes it" means in-memory state. Write the test: load, advance the clock past the TTL, change the provider's rates, convert again, and check the provider was called twice. Then log `snapshot.loadedAt` and `refreshing` at each call.
- **Good prompt for the AI:** "After the TTL expires, what does `table()` return? Trace `snapshot` and `refreshing` across three calls: first load, a call within the TTL, a call after the TTL."
- **Where AI goes wrong:** it may suggest removing the `refreshing` field ("it's not needed"). That fixes staleness but brings back the thundering herd: every request during a refresh calls the provider. Another suggestion is `setInterval` to refresh in the background, which is a redesign and needs shutdown handling.

### Bug 6 (L3): Cross rate upside down

- **Ticket:** #7719, EUR → GBP shows £115 for €100 (should be about £87).
- **Where:** `src/rates.ts`, `getRate`, the cross-rate line.
- **Root cause:** with a USD table, 1 USD = `r[from]` of `from` and `r[to]` of `to`. So 1 `from` = `r[to] / r[from]` of `to`. The code divides the other way round. Conversions that touch USD are fine, which is why the visible tests pass.
- **Fix:**
  ```diff
  -    return this.baseRate(table, from) / this.baseRate(table, to);
  +    return this.baseRate(table, to) / this.baseRate(table, from);
  ```
- **How to find it:** sanity-check with a case you know: GBP → EUR must be more than 1 (a pound is worth more than a euro). Or round-trip: GBP → EUR → GBP should give back roughly the same amount.
- **Good prompt for the AI:** "The table says 1 USD = 0.92 EUR and 1 USD = 0.80 GBP. Derive how many EUR one GBP buys, then check which expression `getRate` uses."
- **Where AI goes wrong:** it may say the formula is "correct because it's the standard cross-rate formula" (it is, with the other convention for the table). Make it derive the formula from the table's documented meaning (`1 unit of base = rates[code] units of code`), not from memory.

## Regression tests to write

```ts
it('picks up new rates after the cache ttl', async () => {
  const provider = new FakeProvider(RATES, { base: 'USD', rates: { ...RATES.rates, EUR: 0.95 } });
  const clock = new ManualClock(0);
  const converter = new CurrencyConverter(new RateService(provider, clock, HOUR));
  expect((await converter.convert(money('USD', 10_000), 'EUR')).minor).toBe(9200);
  clock.advance(HOUR + 1);
  expect((await converter.convert(money('USD', 10_000), 'EUR')).minor).toBe(9500);
});

it('tries again after a failed refresh', async () => {
  const provider = new FakeProvider();
  provider.failNext = 1;
  const converter = new CurrencyConverter(new RateService(provider, new ManualClock(0)));
  await expect(converter.convert(money('USD', 100), 'EUR')).rejects.toThrow();
  expect((await converter.convert(money('USD', 10_000), 'EUR')).minor).toBe(9200);
});

it('computes cross rates', async () => {
  const converter = new CurrencyConverter(new RateService(new FakeProvider(), new ManualClock(0)));
  expect(await converter.convert(money('GBP', 10_000), 'EUR')).toEqual({ currency: 'EUR', minor: 11_500 });
});
```

## Using AI well in this round

1. **Work out the expected number yourself first.** For every money bug, write the correct answer by hand before asking the AI. Then you can judge its fix.
2. **Ask it to label units.** "For each variable in `quote`, say whether it's major units, minor units or a rate, and which direction the rate goes."
3. **Give it the shared helpers.** Bug 3 is invisible unless the assistant sees `currencies.ts`.
4. **Ask "where else is this used?"** before accepting a fix in a shared helper, and before accepting a special case in a caller.
5. **Be suspicious of new dependencies.** "Use decimal.js" may be a good long-term idea, but it isn't the fix for any of these bugs.
6. **Check that it didn't change test numbers.** Money tests are easy to "fix" by updating the expected value.
7. **Run the full suite after each fix.** Bugs 4 and 6 are on neighbouring lines.

## How to test

```bash
npm test -- 10               # visible tests against src/
npm run check -- 10          # visible tests + checks against src/
npm run test:solution -- 10  # visible tests against solution/
npm run check:solution -- 10 # everything against solution/
```

## What interviewers ask afterwards

- **Why store money as integer minor units?** Floats can't represent 0.1 exactly, so sums drift (0.1 + 0.2 = 0.30000000000000004). Integers add exactly. You still need care with conversion, which involves a non-integer rate: do it once, then round once.
- **Why banker's rounding?** Half-up always rounds .5 the same way, so over many transactions it adds a bias. Half-even rounds .5 up half the time and down half the time, so totals stay unbiased. More importantly, it's what the provider uses, so your numbers reconcile with theirs.
- **How would you stop this class of bug in future?** Lint against `||` for defaults (prefer `??`). Property tests: round-trip conversions stay within one minor unit, and every currency in the table converts and formats. A test per currency exponent (0, 2, 3). A `Money` type that can't be built from a float.
- **What if the rate provider is down for an hour?** Serve the last known rates up to a limit (say 24 hours), mark quotes as using stale rates, and alert. Past the limit, stop selling in that currency rather than guess. Bug 5's fix should also keep the old snapshot when a refresh fails, which is worth mentioning.
- **Should the customer's price change between cart and payment?** Usually no. Lock the quote (the rate and the converted amount) with an expiry, say 15 minutes, and charge exactly that.
