/**
 * Date helpers. Timestamps are epoch milliseconds. Customers have a fixed UTC
 * offset in minutes (IST is +330). "Day" always means the customer's local
 * calendar day, because that's what they see on their invoice.
 */
export const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

/** Midnight at the start of the customer's local day that contains `ts`. */
export function startOfLocalDay(ts: number, offsetMin: number): number {
  const off = offsetMin * MINUTE_MS;
  return Math.floor((ts + off) / DAY_MS) * DAY_MS - off;
}

/** Whole days from a to b. Both should be local midnights. */
export function daysBetween(a: number, b: number): number {
  return Math.round((b - a) / DAY_MS);
}

export function addDays(ts: number, days: number): number {
  return ts + days * DAY_MS;
}

/** month0 is 0-based (0 = January). */
export function daysInMonth(year: number, month0: number): number {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}

/**
 * The same local day-of-month `months` later. If that day doesn't exist,
 * use the last day of the month: 31 Jan + 1 month = 28 Feb (29 in a leap year).
 */
export function addMonths(ts: number, months: number, offsetMin: number): number {
  const off = offsetMin * MINUTE_MS;
  const local = new Date(ts + off);
  const day = local.getUTCDate();
  const target = new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + months, 1, local.getUTCHours(), local.getUTCMinutes()),
  );
  target.setUTCDate(Math.min(day, daysInMonth(target.getUTCFullYear(), target.getUTCMonth())));
  return target.getTime() - off;
}

/** "2026-02-15" in the customer's local time. */
export function formatLocalDate(ts: number, offsetMin: number): string {
  return new Date(ts + offsetMin * MINUTE_MS).toISOString().slice(0, 10);
}
