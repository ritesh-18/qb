/** Timezone helpers built on Intl (no extra dependency). */

/** YYYY-MM-DD of an instant in a timezone. */
export function localDate(d: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** Hour (0-23) of an instant in a timezone. */
export function localHour(d: Date, tz: string): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(d));
}

/** Offset of tz from UTC at instant d, in minutes. */
function offsetMinutes(d: Date, tz: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year!, +parts.month! - 1, +parts.day!, +parts.hour!, +parts.minute!, +parts.second!);
  return Math.round((asUtc - d.getTime()) / 60_000);
}

/** The instant when the wall clock in tz shows `date` (YYYY-MM-DD) at hour:minute. */
export function zonedToUtc(date: string, hour: number, minute: number, tz: string): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const guess = new Date(Date.UTC(y, m - 1, d, hour, minute));
  const first = new Date(guess.getTime() - offsetMinutes(guess, tz) * 60_000);
  // Second pass handles DST transitions.
  return new Date(guess.getTime() - offsetMinutes(first, tz) * 60_000);
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function dayOfWeek(date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
}

/** Current and longest run of consecutive days. `days` = set of YYYY-MM-DD with activity. */
export function streaks(days: Set<string>, today: string): { current: number; longest: number } {
  let current = 0;
  let cursor = days.has(today) ? today : addDays(today, -1); // today not done yet keeps the streak alive
  while (days.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  let longest = 0;
  for (const d of days) {
    if (days.has(addDays(d, -1))) continue; // not the start of a run
    let n = 0;
    let c = d;
    while (days.has(c)) {
      n++;
      c = addDays(c, 1);
    }
    longest = Math.max(longest, n);
  }
  return { current, longest };
}
