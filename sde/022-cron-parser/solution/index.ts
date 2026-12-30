export class CronParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CronParseError';
  }
}

export interface CronSchedule {
  minutes: number[];
  hours: number[];
  daysOfMonth: number[];
  months: number[];
  daysOfWeek: number[];
  dayOfMonthWildcard: boolean;
  dayOfWeekWildcard: boolean;
}

interface FieldSpec {
  name: string;
  min: number;
  max: number; // largest value a user may write
  starMax: number; // largest value `*` expands to (6 for day-of-week, so 7 isn't a duplicate Sunday)
}

const FIELDS: FieldSpec[] = [
  { name: 'minute', min: 0, max: 59, starMax: 59 },
  { name: 'hour', min: 0, max: 23, starMax: 23 },
  { name: 'day-of-month', min: 1, max: 31, starMax: 31 },
  { name: 'month', min: 1, max: 12, starMax: 12 },
  { name: 'day-of-week', min: 0, max: 7, starMax: 6 },
];

function toInt(text: string, field: FieldSpec): number {
  if (!/^\d+$/.test(text)) throw new CronParseError(`${field.name}: "${text}" is not a number`);
  return Number(text);
}

function checkBounds(v: number, field: FieldSpec): void {
  if (v < field.min || v > field.max) {
    throw new CronParseError(`${field.name}: ${v} is outside ${field.min}-${field.max}`);
  }
}

function parseField(text: string, field: FieldSpec): number[] {
  const values = new Set<number>();
  for (const item of text.split(',')) {
    if (item === '') throw new CronParseError(`${field.name}: empty list item`);
    const parts = item.split('/');
    if (parts.length > 2) throw new CronParseError(`${field.name}: too many "/" in "${item}"`);
    const [rangePart = '', stepPart] = parts;

    let step = 1;
    if (stepPart !== undefined) {
      step = toInt(stepPart, field);
      if (step < 1) throw new CronParseError(`${field.name}: step must be at least 1`);
    }

    let lo: number;
    let hi: number;
    if (rangePart === '*') {
      lo = field.min;
      hi = field.starMax;
    } else if (rangePart.includes('-')) {
      const bounds = rangePart.split('-');
      if (bounds.length !== 2) throw new CronParseError(`${field.name}: bad range "${rangePart}"`);
      lo = toInt(bounds[0]!, field);
      hi = toInt(bounds[1]!, field);
      checkBounds(lo, field);
      checkBounds(hi, field);
      if (lo > hi) throw new CronParseError(`${field.name}: range ${lo}-${hi} is reversed`);
    } else {
      lo = toInt(rangePart, field);
      checkBounds(lo, field);
      // "5/20" means "from 5 to the end, every 20"
      hi = stepPart !== undefined ? field.starMax : lo;
    }

    for (let v = lo; v <= hi; v += step) values.add(v);
  }
  return [...values].sort((a, b) => a - b);
}

export function parseCron(expr: string): CronSchedule {
  if (typeof expr !== 'string') throw new CronParseError('expression must be a string');
  const parts = expr.trim().split(/\s+/).filter((p) => p !== '');
  if (parts.length !== 5) throw new CronParseError(`expected 5 fields, got ${parts.length}`);

  const parsed = parts.map((p, i) => parseField(p, FIELDS[i]!));
  // 7 is an alias for Sunday (0)
  const dow = [...new Set(parsed[4]!.map((d) => (d === 7 ? 0 : d)))].sort((a, b) => a - b);

  return {
    minutes: parsed[0]!,
    hours: parsed[1]!,
    daysOfMonth: parsed[2]!,
    months: parsed[3]!,
    daysOfWeek: dow,
    dayOfMonthWildcard: parts[2] === '*',
    dayOfWeekWildcard: parts[4] === '*',
  };
}

const TEN_YEARS_MS = 10 * 366 * 24 * 60 * 60 * 1000;

/** Next time (UTC, whole minute) strictly after `after` that matches, or null if none within 10 years. */
export function nextRun(expr: string | CronSchedule, after: Date): Date | null {
  const s = typeof expr === 'string' ? parseCron(expr) : expr;
  const minutes = new Set(s.minutes);
  const hours = new Set(s.hours);
  const doms = new Set(s.daysOfMonth);
  const months = new Set(s.months);
  const dows = new Set(s.daysOfWeek);

  const dayMatches = (d: Date): boolean => {
    const domOk = doms.has(d.getUTCDate());
    const dowOk = dows.has(d.getUTCDay());
    if (s.dayOfMonthWildcard && s.dayOfWeekWildcard) return true;
    if (s.dayOfMonthWildcard) return dowOk;
    if (s.dayOfWeekWildcard) return domOk;
    return domOk || dowOk; // both restricted: classic cron ORs them
  };

  const d = new Date(after.getTime());
  d.setUTCSeconds(0, 0);
  d.setUTCMinutes(d.getUTCMinutes() + 1);
  const limit = after.getTime() + TEN_YEARS_MS;

  // Jump by the largest unit that doesn't match, resetting the smaller units.
  while (d.getTime() <= limit) {
    if (!months.has(d.getUTCMonth() + 1)) {
      d.setUTCMonth(d.getUTCMonth() + 1, 1);
      d.setUTCHours(0, 0, 0, 0);
      continue;
    }
    if (!dayMatches(d)) {
      d.setUTCDate(d.getUTCDate() + 1);
      d.setUTCHours(0, 0, 0, 0);
      continue;
    }
    if (!hours.has(d.getUTCHours())) {
      d.setUTCHours(d.getUTCHours() + 1, 0, 0, 0);
      continue;
    }
    if (!minutes.has(d.getUTCMinutes())) {
      d.setUTCMinutes(d.getUTCMinutes() + 1, 0, 0);
      continue;
    }
    return d;
  }
  return null;
}
