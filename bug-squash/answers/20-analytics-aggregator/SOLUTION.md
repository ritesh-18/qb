# 20 · Analytics aggregator: Bugs, fixes and analysis

## What this round tests

- **Debugging method.** Analytics bugs don't crash. They produce numbers that look plausible. You need to check results by hand with small inputs.
- **Reading unfamiliar code fast.** Five small files. The flow is: raw events → `ingest` → `aggregateDaily` (uses `time.ts` and `stats.ts`) → `summarize`.
- **Using AI critically.** Timezone bugs are where assistants are most confidently wrong: "use `getDate()`" works on your laptop in India and breaks on the UTC server.
- **Explaining fixes.** Why a mean of means is wrong, why distinct counts don't add up, and how nearest-rank percentiles are indexed.

Interviewers score: number of bugs fixed, quality of each fix, whether you wrote a test for the tickets, and how you used the AI.

## Suggested approach for the 45 minutes

1. **(3 min)** `npm test -- 20`. Four failures: percentiles, empty days, IST day, latency stats.
2. **(5 min)** Map the code. `time.ts` and `stats.ts` are shared helpers. Failures in `aggregate` tests are likely caused there.
3. **(15 min)** Start with the direct `stats` failure, then the bucket failures. After each fix, re-run: some failures share a cause.
4. **(15 min)** Tickets. Both say "daily is right, weekly is wrong", so the bug is in how days are combined.
5. Run the full suite after every fix. One bug per commit.

## The bugs

### Bug 1 (L1): percentile index off by one

- **Symptom:** `nearest-rank percentiles of 1..10` gets 6 for p50 instead of 5.
- **Where:** `src/stats.ts`, `percentile()`.
- **Root cause:** `rank` is 1-based ("the 5th value"), arrays are 0-based. The code clamps `rank` to the last index but forgets to subtract 1, so it returns the value after the right one. At p100 the clamp hides the problem, which makes it look correct at the top.
- **Fix:**
  ```diff
  -  return sorted[Math.min(rank, sorted.length - 1)]!;
  +  return sorted[Math.min(rank, sorted.length) - 1]!;
  ```
- **How to find it:** Work through `[1..10]`, p50 by hand: rank = ceil(0.5 × 10) = 5, so the 5th value, index 4.
- **Good prompt for the AI:** "percentile() uses nearest-rank with a 1-based rank. For [1..10] and p50 it returns 6. Walk through the index calculation and fix it."
- **Where AI goes wrong:** Assistants often replace the whole function with linear interpolation (the numpy default). That gives 5.5 for p50, so the test still fails, and the AI then suggests changing the test. The doc comment says nearest-rank. Keep the method, fix the index.

### Bug 2 (L1): the last day of the range is missing

- **Symptom:** `has one bucket for every day in the range` gets 2 buckets for 1 to 3 March.
- **Where:** `src/time.ts`, `daysInRange()`.
- **Root cause:** `t < end` excludes the end day. The doc comment says "both included".
- **Fix:**
  ```diff
  -  for (let t = start; t < end; t += DAY_MS) days.push(...)
  +  for (let t = start; t <= end; t += DAY_MS) days.push(...)
  ```
- **How to find it:** The missing day is always the last one. A single-day range (from = to) returns nothing at all.
- **Good prompt for the AI:** "daysInRange('2026-03-01', '2026-03-03') returns two days. The comment says both ends are included. Fix the loop condition."
- **Where AI goes wrong:** Some assistants add one day to `to` in `aggregateDaily` instead. That fixes this caller and leaves the helper wrong for everyone else.

### Bug 3 (L2): events put in the wrong IST day

- **Symptom:** `puts a late-night order in the right IST day` gets `[2, 0, 0]` instead of `[1, 1, 0]`. An order at 01:30 IST on 2 March is counted on 1 March.
- **Where:** `src/time.ts`, `dayKey()`. The symptom appears in `aggregateDaily`.
- **Root cause:** To get the IST calendar day of a UTC timestamp, you **add** 5 h 30 min and read the UTC date. The code subtracts, which gives the day in UTC−05:30. Every event between 00:00 and 11:00 IST lands on the previous day.
- **Fix:**
  ```diff
  -  return new Date(ts - offsetMinutes * 60_000).toISOString().slice(0, 10);
  +  return new Date(ts + offsetMinutes * 60_000).toISOString().slice(0, 10);
  ```
- **How to find it:** Check one value by hand. 01:30 IST on 2 March is 20:00 UTC on 1 March. Plus 5:30 is 01:30 on 2 March. Minus 5:30 is 14:30 on 1 March. Always test with times near midnight; midday times hide timezone bugs.
- **Good prompt for the AI:** "dayKey should return the IST (UTC+05:30) calendar date of a UTC epoch timestamp. For 2026-03-01T20:00Z it should return 2026-03-02. Check the sign of the offset."
- **Where AI goes wrong:** This is the **AI-trap bug**. A very common suggestion is "use local time": `new Date(ts).getDate()` or `toLocaleDateString()`. On a developer laptop set to IST, the tests pass. On the CI runner or the production server (usually UTC), it's wrong again, and the report changes depending on the machine. Another common suggestion is to use a date library. That's fine in real life, but it's a big change for a sign error. The offset is passed in on purpose so the result doesn't depend on the machine.

### Bug 4 (L2): latencies sorted as strings

- **Symptom:** `computes latency stats per day` gets p50 = 40 and p95 = 80 for `[5, 40, 300, 1200, 80]`. The mean is right.
- **Where:** `src/stats.ts`, `sortNumbers()`. The symptom appears in the daily bucket.
- **Root cause:** `Array.prototype.sort()` with no comparator compares values as **strings**. `"1200" < "300" < "40" < "5" < "80"`. The mean doesn't care about order, which is why only the percentiles are wrong.
- **Fix:**
  ```diff
  -  return [...values].sort();
  +  return [...values].sort((a, b) => a - b);
  ```
- **How to find it:** Mean right but percentiles wrong means the order is wrong. Log the sorted array.
- **Good prompt for the AI:** "The mean is correct but p50 and p95 are wrong for [5, 40, 300, 1200, 80]. Print what sortNumbers returns and explain why."
- **Where AI goes wrong:** If you fix bug 1 first and then paste this test, an assistant may suggest the percentile index is still wrong and change it again. Check the sorted array before touching `percentile`.

### Bug 5 (L3): weekly unique users is a sum of daily uniques

- **Symptom:** Ticket #3307. The weekly unique count is far larger than the user base.
- **Where:** `src/summary.ts`, `summarize()`.
- **Root cause:** Distinct counts don't add up. A user active on 5 days is counted 5 times. The buckets keep `userIds` exactly so the summary can take the union.
- **Fix:**
  ```diff
  -  const uniqueUsers = buckets.reduce((n, b) => n + b.uniqueUsers, 0);
  +  const uniqueUsers = new Set(buckets.flatMap((b) => b.userIds)).size;
  ```
- **How to find it:** Reproduce with one user active on three days. The weekly count should be 1.
- **Good prompt for the AI:** "summarize() reports 3 unique users for a week where one user was active on three days. How should distinct users across days be combined, given each bucket has userIds?"
- **Where AI goes wrong:** Assistants sometimes suggest dividing by the number of days (an "average daily unique users"). That's a different metric with the same name. At scale you'd use HyperLogLog sketches, which can be merged; mention it, but don't build it here.

### Bug 6 (L3): weekly mean latency is a mean of daily means

- **Symptom:** Ticket #3315. The busy, slow day counts the same as each quiet, fast day, so the weekly mean is far too low.
- **Where:** `src/summary.ts`, `summarize()`.
- **Root cause:** Averaging daily means gives each day equal weight. The overall mean must weight each day by its number of events: sum of (mean × events) divided by total events.
- **Fix:**
  ```diff
  -  ... active.reduce((sum, b) => sum + b.meanLatencyMs!, 0) / active.length;
  +  ... active.reduce((sum, b) => sum + b.meanLatencyMs! * b.events, 0) / events;
  ```
- **How to find it:** The visible test with two equally busy days passes, which is exactly the case where the bug doesn't show. Try unequal days: 10 events at 100 ms and 90 at 500 ms should give 460, not 300.
- **Good prompt for the AI:** "Day A: 10 requests, mean 100 ms. Day B: 90 requests, mean 500 ms. What is the overall mean, and does summarize() compute that?"
- **Where AI goes wrong:** Some assistants suggest using the median of daily means, or say the dashboard should show p95 instead. Both change the metric. The fix is a weighted mean. Note also that you can't combine daily **percentiles** this way at all; that needs the raw values or a mergeable sketch (t-digest).

## Regression tests to write

```ts
it('a user active on several days is counted once', () => {
  const events = [ev('u1', '2026-03-02 13:00'), ev('u1', '2026-03-03 13:00'), ev('u2', '2026-03-03 14:00')];
  expect(summarize(aggregateDaily(events, { from: '2026-03-02', to: '2026-03-08' })).uniqueUsers).toBe(2);
});

it('weekly mean latency is weighted by events', () => {
  const summary = summarize([bucket('2026-11-07', 10, ['a'], 100), bucket('2026-11-08', 90, ['b'], 500)]);
  expect(summary.meanLatencyMs).toBe(460);
});
```

A strong extra test: for random events, the summary mean must equal `mean(all latencies)` and the summary unique count must equal `new Set(all userIds).size`. Comparing against a simple, obviously correct calculation is the best way to test aggregations.

## Using AI well in this round

1. **Give it a hand-worked example.** "For [1..10], p50 should be 5 by nearest rank" leaves the AI no room to switch methods.
2. **State the timezone rules.** "The server runs in UTC; the business day is IST; don't use local time." Without that, the AI will reach for `getDate()`.
3. **Ask it to check with numbers, not just read code.** "Compute dayKey for 2026-03-01T20:00Z step by step" catches the sign error at once.
4. **Ask "is this metric additive?"** Counts and sums are; distinct counts, means and percentiles aren't. That one question finds both ticket bugs.
5. **Reject fixes that change the definition of a metric.** Interpolated percentiles, median of means, average daily uniques: all are different numbers with the same label.
6. **Check it didn't change the tests or helpers.**
7. **Run the full suite after each fix**, because bugs 1 and 4 both show up in the same latency test.

## How to test

```bash
npm test -- 20                 # visible tests against src/
npm run check -- 20            # plus the hidden-style checks
npm run test:solution -- 20    # visible tests against solution/
npm run check:solution -- 20   # everything against solution/
```

You can also run the suite in a different timezone to check your fix doesn't depend on the machine: `TZ=UTC npm test -- 20` and `TZ=Asia/Kolkata npm test -- 20` should give the same result.

## What interviewers ask afterwards

- **How would you stop this class of bug in future?** Lint rule `@typescript-eslint/require-array-sort-compare` for bug 4. Property-based tests that compare aggregates with a brute-force calculation for bugs 5 and 6. Run CI in a non-local timezone (or two) for bug 3.
- **How do you compute weekly p95 without keeping every latency?** Use a mergeable sketch: t-digest or HDR histogram per day, merged for the week. Never average percentiles.
- **How do you count unique users across months cheaply?** HyperLogLog: about 1.6 KB per counter, about 1% error, and sketches merge by union. Redis has it built in (`PFADD`, `PFCOUNT`, `PFMERGE`).
- **Why store timestamps in UTC and convert at report time?** UTC is unambiguous. The business day depends on who is reading the report (IST for India, but a Dubai team may want GST+4). Convert at the edge.
- **What about countries with daylight saving?** A fixed offset no longer works. Use an IANA zone name (`Europe/London`) with `Intl` or a date library, and remember some days have 23 or 25 hours.
