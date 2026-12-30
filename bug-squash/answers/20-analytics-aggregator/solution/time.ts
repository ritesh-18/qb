// Reports use business days in a fixed UTC offset. For India that is IST, UTC+05:30,
// so the day 2026-03-02 runs from 2026-03-01T18:30Z to 2026-03-02T18:30Z.

export const IST_OFFSET_MINUTES = 330;
const DAY_MS = 86_400_000;

/** 'YYYY-MM-DD' of the business day containing `ts` (epoch ms) at the given UTC offset. */
export function dayKey(ts: number, offsetMinutes: number): string {
  return new Date(ts + offsetMinutes * 60_000).toISOString().slice(0, 10);
}

/** Every day from `from` to `to`, both included, as 'YYYY-MM-DD'. */
export function daysInRange(from: string, to: string): string[] {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) throw new Error(`bad date range ${from}..${to}`);
  const days: string[] = [];
  for (let t = start; t <= end; t += DAY_MS) days.push(new Date(t).toISOString().slice(0, 10));
  return days;
}
