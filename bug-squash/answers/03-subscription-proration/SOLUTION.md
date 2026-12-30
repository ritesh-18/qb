# 03 · Subscription billing with proration: Bugs, fixes and analysis

## What this round tests

- **Debugging method with dates.** Date bugs hide until a particular day, month or time zone. You need to pick inputs that expose them (the 31st, February, 1:30 am in India) and calculate the expected answer by hand.
- **Reading unfamiliar code fast.** `billing.ts` calls everything else. Know which helper each number comes from.
- **Using AI critically.** Assistants know the general shape of proration code, so they confidently "fix" it towards a textbook version that is wrong for this codebase's rules.
- **Explaining fixes.** Money and calendars: the interviewer will ask "what about leap years?" and "what about a customer in a different time zone?"

What interviewers score: bugs fixed, fixes at the root cause, a failing test written for each ticket, and how you used and checked the AI.

## Suggested approach for the 45 minutes

1. **(3 min)** `npm test -- 03`. Five failures: subscribing, three plan-change tests, and credit across renewals.
2. **(5 min)** Map `changePlan`: today → end → periodDays → remaining → prorate twice → invoice or credit. Map `renewDue`: anchor + cycle → `addMonths` → `issue` → `applyCredit`.
3. **(20 min)** Fix the visible failures. Work out the expected numbers by hand for the February test first (14 of 28 days, ₹299 → ₹999), so you know which input to the formula is wrong.
4. **(12 min)** Tickets: write a test with a signup on 31 Jan, and one with a 14-day trial. Fix.
5. **(5 min)** `npm run check -- 03`, notes.

## The bugs

| # | Level | Area | File |
| --- | --- | --- | --- |
| 1 | L1 | Every cycle assumed to be 30 days | `billing.ts` `changePlan` |
| 2 | L1 | Rounding goes against the customer | `billing.ts` `changePlan` |
| 3 | L2 | Time zone offset in the wrong unit | `dates.ts` `startOfLocalDay` |
| 4 | L2 | Account credit never used up | `invoices.ts` `applyCredit` |
| 5 | L3 | 31 Jan + 1 month = 3 March | `dates.ts` `addMonths` |
| 6 | L3 | Trial one day short | `billing.ts` `subscribe` |

### Bug 1 (L1): every cycle assumed to be 30 days

- **Symptom:** The February upgrade says "14 of 30 days" and charges the wrong amount. April (30 days) works, which is why one upgrade test passes.
- **Where:** `billing.ts`, `changePlan`.
- **Root cause:** `const periodDays = 30;`. The cycle has a real start and end; its length is the days between them.
- **Fix:**
  ```diff
  -    const periodDays = 30;
  +    const periodDays = daysBetween(startOfLocalDay(sub.periodStart, tz), end);
  ```
- **How to find it:** The failure message shows "14 of 30 days" for February. The hard-coded constant is right below.
- **Good prompt for the AI:** "The cycle length must be the number of local days between `sub.periodStart` and `sub.periodEnd`. Replace the constant using the helpers already in `dates.ts`."
- **Where AI goes wrong (this is the AI trap in this question):** The common suggestion is `daysInMonth(year, month)` of today's date. That passes all the visible tests, because they all start on the 1st. It's wrong for a cycle from 15 Jan to 15 Feb (31 days, but February has 28). A cycle is not a calendar month. The checks include exactly that case.

### Bug 2 (L1): rounding goes against the customer

- **Symptom:** In March (12 of 31 days left), the charge is ₹386.71 instead of ₹386.70 and the credit ₹115.74 instead of ₹115.75. The customer pays 2 paise too much.
- **Where:** `billing.ts`, `changePlan`.
- **Root cause:** The policy in `proration.ts` says charges round down and credits round up. The call site passes `'up'` for the charge and `'down'` for the credit.
- **Fix:**
  ```diff
  -    const credit = prorate(oldPlan.monthlyPrice, remaining, periodDays, 'down');
  -    const charge = prorate(newPlan.monthlyPrice, remaining, periodDays, 'up');
  +    const credit = prorate(oldPlan.monthlyPrice, remaining, periodDays, 'up');
  +    const charge = prorate(newPlan.monthlyPrice, remaining, periodDays, 'down');
  ```
- **How to find it:** Compute the exact values (38670.97 and 11574.19) and compare with what the test expects. The doc comment on `prorate` states the rule.
- **Good prompt for the AI:** "Here's the rounding policy in the comment on `prorate`. Check each call in `changePlan` against it."
- **Where AI goes wrong:** It may change `prorate` itself to use `Math.round`. That breaks the policy everywhere and still fails the test.

### Bug 3 (L2): time zone offset in the wrong unit

- **Symptom:** An Indian customer's cycle ends at 05:24:30 IST instead of midnight, and an upgrade at 1:30 am on 15 Feb is counted as 14 Feb (15 days left instead of 14).
- **Where:** The tests that fail are in billing, but the cause is `startOfLocalDay` in `dates.ts`.
- **Root cause:** `offsetMin` is minutes, but it's multiplied by 1000 as if it were seconds. So +330 minutes becomes 5.5 minutes, and "local midnight" is really just before UTC midnight. Between 00:00 and 05:30 IST, the "local day" is the previous day.
- **Fix:**
  ```diff
  -  const off = offsetMin * 1000;
  +  const off = offsetMin * MINUTE_MS;
  ```
- **How to find it:** Two failing tests mention India. Print `new Date(sub.periodEnd).toISOString()`: it's `2026-02-28T23:54:30Z`, not `2026-02-28T18:30:00Z`. A 5.5-minute error next to a 5.5-hour offset points at a unit mistake. The `MINUTE_MS` constant is right there and unused in this function.
- **Good prompt for the AI:** "`startOfLocalDay(ist(2026, 2, 15, 1, 30), 330)` should be midnight on 15 Feb in India, which is 2026-02-14T18:30Z. Trace the function with those inputs and check every unit."
- **Where AI goes wrong:** Assistants often suggest switching to `Intl.DateTimeFormat` or a date library. That's a rewrite, and it changes behaviour for every caller. Another common suggestion is to "fix" the IST test by using UTC times. Both miss a one-word unit bug.

### Bug 4 (L2): account credit never used up

- **Symptom:** After a downgrade gives ₹350 credit, May uses ₹299 of it, but the balance stays at ₹350, and June is free too.
- **Where:** The symptom is in renewals (`billing.ts`), the cause is `applyCredit` in `invoices.ts`.
- **Root cause:** `applyCredit` returns `creditLeft: available`, the credit before it was applied. `issue` trusts it and writes it back.
- **Fix:**
  ```diff
  -    creditLeft: available,
  +    creditLeft: available - applied,
  ```
- **How to find it:** The test checks `creditBalance` right after May: 35000, expected 5100. Follow where `creditBalance` is written: only in `issue`, from `applyCredit`'s result.
- **Good prompt for the AI:** "After `issue()` the customer's credit balance hasn't gone down. Here's `issue` and `applyCredit`. Which value is wrong, and where is it computed?"
- **Where AI goes wrong:** It may suggest `customer.creditBalance = 0` in `issue` after applying credit. That throws away credit when the credit is bigger than the invoice (the visible test catches it: 5100 must be left). The checks also test a big credit spread over three renewals.

### Bug 5 (L3): 31 Jan + 1 month = 3 March

- **Symptom (ticket #881):** Signups on the 31st renew on the 3rd of the month after next, and a month is skipped.
- **Where:** `dates.ts`, `addMonths`.
- **Root cause:** `Date.UTC(2026, 1, 31)` is "31 February", which JavaScript silently rolls over to 3 March. The comment says the day should be clamped to the last day of the target month.
- **Fix:**
  ```diff
  -    Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + months, day, local.getUTCHours(), local.getUTCMinutes()),
  +    Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + months, 1, local.getUTCHours(), local.getUTCMinutes()),
     );
  +  target.setUTCDate(Math.min(day, daysInMonth(target.getUTCFullYear(), target.getUTCMonth())));
  ```
  Building the date on day 1 first, then setting a clamped day, can't overflow.
- **How to find it:** The ticket says "31st" and "mid-month is fine". That's the classic sign of date overflow. Test `addMonths` on 31 Jan, 31 Mar and 31 Jan in a leap year.
- **Good prompt for the AI:** "What does `new Date(Date.UTC(2026, 1, 31))` return in JavaScript? Then fix `addMonths` so it clamps to the last day of the target month, as its comment says."
- **Where AI goes wrong:** It may suggest calling `addMonths(sub.periodEnd, 1)` (from the previous end) instead of from the anchor. That makes the 31 Jan customer drift to the 28th forever (28 Feb, 28 Mar, 28 Apr). The anchor design is correct; only the helper is wrong.

### Bug 6 (L3): trial one day short

- **Symptom (ticket #893):** A 14-day trial starting 1 March charges at the start of 14 March. A 1-day trial charges on the signup day.
- **Where:** `billing.ts`, `subscribe`.
- **Root cause:** `addDays(today, trialDays - 1)` counts inclusively, as if the end date were the last trial day. But `trialEndsAt` is when the paid cycle **starts**, so it's the midnight after the last trial day: `today + trialDays`.
- **Fix:**
  ```diff
  -      const trialEndsAt = addDays(today, opts.trialDays - 1);
  +      const trialEndsAt = addDays(today, opts.trialDays);
  ```
- **How to find it:** Use the 1-day trial from the ticket. It's the smallest example: signup day is day 1, the charge must be at the next midnight. With `- 1` it's the same midnight as signup.
- **Good prompt for the AI:** "Trial days are whole local days starting today. Is `trialEndsAt` the last trial day or the first paid moment? Check with a 1-day trial."
- **Where AI goes wrong:** It may change the comparison in `renewDue` from `>=` to `>`. That delays every renewal by a millisecond, not a day, and doesn't fix the trial.

## Regression tests to write

```ts
it('31 Jan + 1 month is the last day of February', () => {
  expect(addMonths(ist(2026, 1, 31), 1, IST)).toBe(ist(2026, 2, 28));
  expect(addMonths(ist(2028, 1, 31), 1, IST)).toBe(ist(2028, 2, 29));
});

it('a 14-day trial charges at midnight after day 14', () => {
  clock = ist(2026, 3, 1, 10);
  svc.subscribe('c_asha', 'basic', { trialDays: 14 });
  clock = ist(2026, 3, 14, 23, 30);
  expect(svc.renewDue()).toHaveLength(0);
  clock = ist(2026, 3, 15, 0, 1);
  expect(svc.renewDue()).toHaveLength(1);
});
```

## Using AI well in this round

1. **Do the arithmetic yourself first.** Know that the February answer is ₹350.00 before you ask. Then you can tell immediately whether the AI's fix is right.
2. **Give concrete dates and offsets** in prompts: "1:30 am IST on 15 Feb" beats "time zone issue".
3. **Ask what a JavaScript built-in really does** (`Date.UTC(2026, 1, 31)`), then decide the fix yourself.
4. **Reject rewrites to a date library** in a bug-squash round. The fix is one unit or one clamp.
5. **Ask for edge cases:** "Which dates would break this?" Assistants are good at listing the 31st, leap years and midnight.
6. **Run the whole suite after each fix.** Bug 3 shows up in two tests; one fix should turn both green.
7. **Keep a fix log** with the input that exposed each bug.

## How to test

```bash
npm test -- 03                 # visible tests (5 fail at the start)
npx vitest 03                  # watch mode
npm run check -- 03            # visible tests + checks for the tickets
npm run test:solution -- 03    # reference solution
npm run check:solution -- 03   # reference solution with checks
```

## What interviewers ask afterwards

- **"How would you prevent date bugs like these?"** Use one well-tested date module (or a library like Temporal or Luxon) and ban raw `Date` arithmetic elsewhere. Keep a table-driven test of nasty dates: 31st, 29 Feb, 00:00–05:30 IST, DST changes for other countries.
- **"Why store an anchor instead of adding a month to the last period end?"** Adding to the last end loses the 31st forever after February. Counting from the anchor keeps the customer on the 31st whenever that month has one.
- **"Why do charges round down and credits round up?"** So rounding is always in the customer's favour by at most 1 paisa. It costs almost nothing and removes a whole class of complaints and legal risk. Whatever the rule, it must be written down and applied in one place.
- **"What happens when a customer changes time zone?"** Decide what the cycle anchors to. Most systems keep the original anchor instant and only change how dates are displayed, so the billing moment doesn't move.
- **"Credit balance across two servers?"** Two renewals could read the same balance. Store credit as ledger entries (credit added, credit used) and compute the balance, or use a conditional update in the database.
