# 022 · Cron expression parser

**Topic:** parsing, date arithmetic, scheduling · **Asked at:** platform and infra teams (Atlassian, Zoho, Freshworks, Razorpay, Stripe)

Parse a standard 5-field cron expression (`minute hour day-of-month month day-of-week`) and work out when it fires next. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 022          # your code
npm run test:solution -- 022   # the reference solution
```

---

## L1 · Parse `*`, numbers and lists

```ts
const s = parseCron('0,30 9 1,15 * 1');
s.minutes;      // [0, 30]
s.hours;        // [9]
s.daysOfMonth;  // [1, 15]
s.months;       // [1, 2, ..., 12]
s.daysOfWeek;   // [1]          (Monday)
s.dayOfMonthWildcard; // false
s.dayOfWeekWildcard;  // false
```

- `parseCron(expr: string): CronSchedule`. The five fields are separated by one or more spaces. Leading and trailing spaces are ignored.
- Allowed values: minute `0-59`, hour `0-23`, day-of-month `1-31`, month `1-12`, day-of-week `0-7`, where both `0` and `7` mean Sunday. In the output, `7` becomes `0`.
- A field is `*` (every value), a number, or a comma-separated list of those. `*` in day-of-week expands to `0-6`.
- Every array in the result is **sorted ascending with no duplicates**.
- `dayOfMonthWildcard` / `dayOfWeekWildcard` are `true` when that field is exactly `*`. You need them in L3.
- Throw `CronParseError` (exported) for: not exactly 5 fields, a value out of range, anything that isn't a non-negative integer (`abc`, `-1`, `1.5`), and empty list items (`1,,2`).

## L2 · Ranges and steps

- `a-b` is every value from `a` to `b` inclusive: `9-17`, `1-5`.
- `*/n` is every n-th value starting at the field minimum: `*/15` in minutes is `0,15,30,45`; `*/10` in day-of-month is `1,11,21,31`.
- `a-b/n` steps inside a range: `10-20/5` is `10,15,20`.
- `a/n` means "from `a` to the end of the field, every `n`": `5/20` in minutes is `5,25,45`.
- Ranges and steps can be mixed in a list: `1-3,10,50-59/4`.
- Throw `CronParseError` for a step of `0`, a reversed range (`5-1`), a range end out of bounds, a missing number (`*/`, `1-`), or more than one `/`.

## L3 · `nextRun(expr, after)`

- `nextRun(expr: string | CronSchedule, after: Date): Date | null` returns the first matching time **strictly after** `after`, at a whole minute (seconds and milliseconds are 0).
- All calculations use **UTC** (`getUTCHours`, `setUTCDate` and so on), so the tests behave the same on every machine.
- **Day rule (classic cron):** if both day-of-month and day-of-week are restricted (not `*`), a day matches when **either** matches. If one of them is `*`, only the other one counts. So `0 0 13 * 5` means "midnight on the 13th *or* on any Friday".
- If nothing matches within 10 years (for example `0 0 30 2 *`, February 30th), return `null`.
- A string argument is parsed first, so an invalid string throws `CronParseError`.
- Don't mutate `after`.
- Don't loop minute by minute over years. Skip whole months, days and hours that can't match.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
