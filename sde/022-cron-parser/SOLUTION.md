# 022 · Cron expression parser: Solution and analysis

## Why interviewers ask this

- **It's a small, complete parser.** You have to split input, validate it carefully and produce a clean data structure. Interviewers watch whether you reject bad input with clear errors or silently accept `60` minutes.
- **Date arithmetic is where real bugs live.** Month lengths, leap years, year rollover and time zones break scheduling code in production all the time. A good answer shows you know which parts are hard.
- **It's everywhere in backend systems.** Linux `cron`, Kubernetes `CronJob`, GitHub Actions `schedule:`, AWS EventBridge, Quartz in Java, `node-cron` and BullMQ repeatable jobs all accept cron expressions. Many teams have built a "run this report every Monday at 9" feature on top of one.

**At SDE-2 level, they expect you to:** write a parser that handles `*`, numbers, lists, ranges and steps with good validation in about 20 minutes, then compute the next run time without a minute-by-minute loop, and know about the day-of-month / day-of-week OR rule.

## The key idea

**Parse each field into a sorted set of allowed values.** After that, the five fields are just five lookup sets.

```
 "*/15  9-17  *     *   1-5"
   │     │    │     │    └─ daysOfWeek  {1,2,3,4,5}
   │     │    │     └────── months      {1..12}
   │     │    └──────────── daysOfMonth {1..31}   (wildcard)
   │     └───────────────── hours       {9..17}
   └─────────────────────── minutes     {0,15,30,45}
```

Each list item has the shape `range[/step]`, where `range` is `*`, `a`, or `a-b`. One small function handles every item:

```
 item      → lo..hi, step
 "*"       → min..max, 1
 "*/15"    → min..max, 15
 "10-20/5" → 10..20, 5
 "5/20"    → 5..max, 20
 "7"       → 7..7, 1
```

**For `nextRun`, jump by the biggest unit that doesn't match.** Start one minute after `after`. If the month is wrong, jump to the 1st of next month at 00:00. If the day is wrong, jump to the next day at 00:00. If the hour is wrong, jump to the next hour at :00. If the minute is wrong, add one minute. When everything matches, you're done.

```
 after = Fri 2024-01-05 17:50, expr "*/15 9-17 * * 1-5"
 17:51  minute ✗  → 17:52 ... 18:00
 18:00  hour ✗    → 19:00 ... 00:00 Sat
 Sat    day ✗     → Sun 00:00 → Mon 00:00
 Mon 00:00 hour ✗ → ... 09:00
 Mon 09:00 all ✓  → answer
```

Each jump resets the smaller units, so you never skip a valid time. The worst case is a few thousand day steps over 10 years, which is fast.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `*`, numbers, lists | One `parseField(text, spec)` per field. Field limits live in a table, not in five `if` blocks. Output is sorted and de-duplicated. |
| L2 | `a-b`, `*/n`, `a-b/n`, `a/n` | Every item becomes `(lo, hi, step)`. Lists, ranges and steps then share one loop. |
| L3 | `nextRun` with OR day rule | Precompute `Set`s, then "jump by the biggest wrong unit". Use UTC so tests don't depend on the machine's time zone. Give up after 10 years and return `null`. |

### Why keep the wildcard flags?

After parsing, `*` in day-of-month and `1-31` look the same: both are `{1..31}`. But cron treats them differently. With `0 0 1-31 * 5`, both day fields are restricted, so the OR rule makes it fire every day. With `0 0 * * 5`, only Fridays. You can only tell these apart if the parser records whether the field was `*`.

> **Real-world gotcha:** Vixie cron (the classic Linux one) treats any field *starting* with `*`, such as `*/2`, as a wildcard for this rule. This README uses "exactly `*`" because it's simpler to explain. Mention the difference in an interview: it shows you've read real cron docs.

### Why UTC?

A schedule like "2:30 AM every day" doesn't exist on the day clocks spring forward for daylight saving, and happens twice when they fall back. Real schedulers (Kubernetes `CronJob` has a `timeZone` field, Quartz has misfire rules) need a policy for this. Using UTC keeps the exercise focused. Say this out loud instead of ignoring it.

### Why return `null` instead of looping forever?

`0 0 30 2 *` never fires. A naive loop would spin forever and hang the scheduler. The 10-year limit covers the longest real gap: a leap day after a skipped century leap year (2096 to 2104) is 8 years.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function parseField(text: string, field: FieldSpec): number[] {
  const values = new Set<number>();
  for (const item of text.split(',')) {
    if (item === '') throw new CronParseError(`${field.name}: empty list item`);
    const parts = item.split('/');
    if (parts.length > 2) throw new CronParseError(`too many "/"`);
    const [rangePart = '', stepPart] = parts;
    let step = 1;
    if (stepPart !== undefined) {
      step = toInt(stepPart, field);
      if (step < 1) throw new CronParseError('step must be at least 1');
    }
    let lo: number, hi: number;
    if (rangePart === '*') { lo = field.min; hi = field.starMax; }
    else if (rangePart.includes('-')) { /* parse a-b, check bounds and order */ }
    else { lo = toInt(rangePart, field); checkBounds(lo, field); hi = stepPart !== undefined ? field.starMax : lo; }
    for (let v = lo; v <= hi; v += step) values.add(v);
  }
  return [...values].sort((a, b) => a - b);
}

// nextRun: jump by the largest unit that doesn't match
while (d.getTime() <= limit) {
  if (!months.has(d.getUTCMonth() + 1)) { d.setUTCMonth(d.getUTCMonth() + 1, 1); d.setUTCHours(0, 0, 0, 0); continue; }
  if (!dayMatches(d))                   { d.setUTCDate(d.getUTCDate() + 1);     d.setUTCHours(0, 0, 0, 0); continue; }
  if (!hours.has(d.getUTCHours()))      { d.setUTCHours(d.getUTCHours() + 1, 0, 0, 0); continue; }
  if (!minutes.has(d.getUTCMinutes()))  { d.setUTCMinutes(d.getUTCMinutes() + 1, 0, 0); continue; }
  return d;
}
return null;
```

`setUTCMonth(11 + 1, 1)` rolls into January of the next year, and `setUTCDate(32)` rolls into the next month. The `Date` object does the calendar maths, so you don't need a month-length table.

## Complexity

| Operation | Time | Notes |
| --- | --- | --- |
| `parseCron` | O(total values) | At most 60 + 24 + 31 + 12 + 8 values. Effectively constant. |
| `nextRun` | O(days to next match) | Worst case about 3,660 day steps (10 years), plus at most 24 hour steps and 60 minute steps once the day matches. |
| Space | O(1) | Five small sets. |

A faster `nextRun` would jump directly to the next allowed value in each sorted array (binary search) instead of stepping one unit at a time. It's rarely needed.

## Common mistakes

1. **Looping minute by minute.** For `0 0 29 2 *` that's millions of iterations. Interviewers ask "what about a yearly job?" to catch this.
2. **Using local time methods** (`getHours`, `setDate`). Tests pass on your laptop and fail in CI, which runs in UTC.
3. **Ignoring the OR rule** for day-of-month and day-of-week, or applying it when one side is `*`.
4. **Not resetting smaller units after a jump.** If you move to the next day but keep the minute at 47, you skip 00:00 to 00:46.
5. **Returning `after` itself when it matches.** The next run must be strictly later, or a scheduler fires the same job twice.
6. **Weak validation.** `Number('')` is `0` and `parseInt('5abc')` is `5`. Use a regex like `/^\d+$/` before converting.
7. **Making `*` in day-of-week produce both 0 and 7**, which then shows Sunday twice.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| expands `*` to the full range | Field limits are right, and day-of-week `*` is `0-6`. |
| sorts, de-duplicates, 7 is Sunday | Output is canonical, so callers can compare schedules. |
| wildcard flags | The parser keeps the information L3 needs. |
| rejects junk, out-of-range values, empty items | Validation, including the `Number('')` and `-1` traps. |
| `*/n`, `a-b/n`, `a/n` | Each step form starts at the right place. `*/10` in day-of-month starts at 1, not 0. |
| strictly after, whole minute | Mistake 5, and seconds are dropped. |
| rolls over day, month and year | Calendar arithmetic, including December to January. |
| OR rule | Both directions: the Friday wins first, then the 13th. |
| business hours across a weekend | Several jumps in a row with smaller units reset (mistake 4). |
| leap day and impossible dates | Long gaps finish quickly, and impossible schedules return `null` instead of hanging. |
| does not mutate the input | Callers often reuse the same `Date`. |

## How to test

```bash
cd practice/sde
npm test -- 022
npx vitest 022                  # watch mode
npx vitest run 022 -t "L2"      # one level
npm run test:solution -- 022
```

## Follow-up questions to expect

- **"Support time zones."** Store the schedule's zone (for example `Asia/Kolkata`). Compute candidate times in that zone's wall-clock time, then convert to UTC with a library such as Luxon or `Temporal`. Decide what happens in DST gaps (skip or run at the next valid time) and overlaps (run once). Kubernetes and Quartz both document their choice.
- **"How does a scheduler use this for a million jobs?"** Don't poll every job each minute. Store each job's `nextRunAt` in a database index or a min-heap. A worker takes jobs where `nextRunAt <= now`, runs them, then computes and saves the new `nextRunAt`. See question 021 for the heap-based scheduler.
- **"The scheduler was down for an hour. What happens to missed runs?"** You need a misfire policy: run once now, run every missed time, or skip to the next. Kubernetes has `startingDeadlineSeconds` for this. Reports usually want "run once", billing jobs may want "run each missed one".
- **"Two scheduler instances are running. How do you avoid running a job twice?"** Use a lease or lock per job run (for example a row update with `WHERE next_run_at = :old` so only one instance wins), or leader election (question 059). Make the job itself idempotent too.
- **"Add seconds, or names like `MON` and `JAN`."** Seconds is a sixth field with the same parser (Quartz and Spring use six or seven fields). Names are a lookup table applied before `toInt`. Macros like `@daily` map to fixed expressions.
