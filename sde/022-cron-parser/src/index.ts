// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export class CronParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CronParseError';
  }
}

export interface CronSchedule {
  minutes: number[]; // 0-59, sorted, unique
  hours: number[]; // 0-23
  daysOfMonth: number[]; // 1-31
  months: number[]; // 1-12
  daysOfWeek: number[]; // 0-6, Sunday = 0 (7 is accepted as Sunday)
  dayOfMonthWildcard: boolean; // true when the field was exactly "*"
  dayOfWeekWildcard: boolean;
}

// L1: *, numbers and comma lists. L2: ranges (a-b) and steps (*/n, a-b/n, a/n).
export function parseCron(expr: string): CronSchedule {
  throw new Error('TODO');
}

// L3
export function nextRun(expr: string | CronSchedule, after: Date): Date | null {
  throw new Error('TODO');
}
