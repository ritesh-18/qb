import { describe, it, expect } from 'vitest';
import { parseCron, nextRun, CronParseError } from '../src/index';

const range = (lo: number, hi: number, step = 1) => {
  const out: number[] = [];
  for (let v = lo; v <= hi; v += step) out.push(v);
  return out;
};
const utc = (iso: string) => new Date(iso);

describe('L1 · parse *, numbers and lists', () => {
  it('expands * to the full range of every field', () => {
    const s = parseCron('* * * * *');
    expect(s.minutes).toEqual(range(0, 59));
    expect(s.hours).toEqual(range(0, 23));
    expect(s.daysOfMonth).toEqual(range(1, 31));
    expect(s.months).toEqual(range(1, 12));
    expect(s.daysOfWeek).toEqual(range(0, 6));
  });

  it('parses single numbers and comma lists', () => {
    const s = parseCron('0,30 9 1,15 * 1');
    expect(s.minutes).toEqual([0, 30]);
    expect(s.hours).toEqual([9]);
    expect(s.daysOfMonth).toEqual([1, 15]);
    expect(s.months).toEqual(range(1, 12));
    expect(s.daysOfWeek).toEqual([1]);
  });

  it('sorts and de-duplicates values, and treats 7 as Sunday', () => {
    const s = parseCron('45,5,45 23,0 * 12,1 7,0,3');
    expect(s.minutes).toEqual([5, 45]);
    expect(s.hours).toEqual([0, 23]);
    expect(s.months).toEqual([1, 12]);
    expect(s.daysOfWeek).toEqual([0, 3]);
  });

  it('tolerates extra whitespace between fields', () => {
    expect(parseCron('  5   4 * *   * ').minutes).toEqual([5]);
  });

  it('records which day fields are wildcards', () => {
    expect(parseCron('* * * * *')).toMatchObject({ dayOfMonthWildcard: true, dayOfWeekWildcard: true });
    expect(parseCron('0 0 1 * *')).toMatchObject({ dayOfMonthWildcard: false, dayOfWeekWildcard: true });
    expect(parseCron('0 0 * * 5')).toMatchObject({ dayOfMonthWildcard: true, dayOfWeekWildcard: false });
  });

  it('rejects the wrong number of fields, out-of-range values and junk', () => {
    expect(() => parseCron('* * * *')).toThrow(CronParseError);
    expect(() => parseCron('* * * * * *')).toThrow(CronParseError);
    expect(() => parseCron('60 * * * *')).toThrow(CronParseError);
    expect(() => parseCron('* 24 * * *')).toThrow(CronParseError);
    expect(() => parseCron('* * 0 * *')).toThrow(CronParseError);
    expect(() => parseCron('* * 32 * *')).toThrow(CronParseError);
    expect(() => parseCron('* * * 13 *')).toThrow(CronParseError);
    expect(() => parseCron('* * * * 8')).toThrow(CronParseError);
    expect(() => parseCron('abc * * * *')).toThrow(CronParseError);
    expect(() => parseCron('1,,2 * * * *')).toThrow(CronParseError);
    expect(() => parseCron('-1 * * * *')).toThrow(CronParseError);
  });
});

describe('L2 · ranges and steps', () => {
  it('supports */n steps', () => {
    expect(parseCron('*/15 * * * *').minutes).toEqual([0, 15, 30, 45]);
    expect(parseCron('* */6 * * *').hours).toEqual([0, 6, 12, 18]);
    expect(parseCron('* * */10 * *').daysOfMonth).toEqual([1, 11, 21, 31]);
  });

  it('supports a-b ranges, including day-of-week ranges', () => {
    expect(parseCron('* 9-17 * * *').hours).toEqual(range(9, 17));
    expect(parseCron('* * * * 1-5').daysOfWeek).toEqual([1, 2, 3, 4, 5]);
    expect(parseCron('* * * * 5-7').daysOfWeek).toEqual([0, 5, 6]);
  });

  it('supports a-b/n and a/n (from a to the end of the field)', () => {
    expect(parseCron('10-20/5 * * * *').minutes).toEqual([10, 15, 20]);
    expect(parseCron('5/20 * * * *').minutes).toEqual([5, 25, 45]);
  });

  it('mixes ranges, steps and numbers in one list', () => {
    expect(parseCron('1-3,10,50-59/4 * * * *').minutes).toEqual([1, 2, 3, 10, 50, 54, 58]);
  });

  it('rejects bad ranges and steps', () => {
    expect(() => parseCron('*/0 * * * *')).toThrow(CronParseError);
    expect(() => parseCron('5-1 * * * *')).toThrow(CronParseError);
    expect(() => parseCron('*/ * * * *')).toThrow(CronParseError);
    expect(() => parseCron('1- * * * *')).toThrow(CronParseError);
    expect(() => parseCron('1-70 * * * *')).toThrow(CronParseError);
    expect(() => parseCron('1/2/3 * * * *')).toThrow(CronParseError);
  });
});

describe('L3 · nextRun', () => {
  it('returns the next whole minute, strictly after the given time', () => {
    expect(nextRun('* * * * *', utc('2024-01-01T10:15:30Z'))).toEqual(utc('2024-01-01T10:16:00Z'));
    expect(nextRun('* * * * *', utc('2024-01-01T10:16:00Z'))).toEqual(utc('2024-01-01T10:17:00Z'));
  });

  it('rolls over to the next day, month and year', () => {
    expect(nextRun('30 9 * * *', utc('2024-01-01T10:00:00Z'))).toEqual(utc('2024-01-02T09:30:00Z'));
    expect(nextRun('0 0 1 1 *', utc('2024-06-15T12:00:00Z'))).toEqual(utc('2025-01-01T00:00:00Z'));
    expect(nextRun('59 23 31 12 *', utc('2024-12-31T23:59:00Z'))).toEqual(utc('2025-12-31T23:59:00Z'));
  });

  it('matches day-of-week alone when day-of-month is *', () => {
    // 2024-01-03 is a Wednesday; next Monday is the 8th
    expect(nextRun('0 9 * * 1', utc('2024-01-03T00:00:00Z'))).toEqual(utc('2024-01-08T09:00:00Z'));
  });

  it('ORs day-of-month and day-of-week when both are restricted', () => {
    // "midnight on the 13th, or on any Friday"
    expect(nextRun('0 0 13 * 5', utc('2024-01-01T00:00:00Z'))).toEqual(utc('2024-01-05T00:00:00Z'));
    expect(nextRun('0 0 13 * 5', utc('2024-01-12T00:00:00Z'))).toEqual(utc('2024-01-13T00:00:00Z'));
  });

  it('handles business-hours schedules across a weekend', () => {
    // Friday 2024-01-05 17:50 -> next is Monday 09:00
    expect(nextRun('*/15 9-17 * * 1-5', utc('2024-01-05T17:50:00Z'))).toEqual(utc('2024-01-08T09:00:00Z'));
  });

  it('finds the next leap day and returns null for impossible dates', () => {
    expect(nextRun('0 0 29 2 *', utc('2024-03-01T00:00:00Z'))).toEqual(utc('2028-02-29T00:00:00Z'));
    expect(nextRun('0 0 30 2 *', utc('2024-01-01T00:00:00Z'))).toBeNull();
    expect(nextRun('0 0 31 4 *', utc('2024-01-01T00:00:00Z'))).toBeNull();
  });

  it('accepts an already parsed schedule and rejects invalid strings', () => {
    const s = parseCron('0 12 * * *');
    expect(nextRun(s, utc('2024-01-01T12:00:00Z'))).toEqual(utc('2024-01-02T12:00:00Z'));
    expect(() => nextRun('0 25 * * *', utc('2024-01-01T00:00:00Z'))).toThrow(CronParseError);
  });

  it('does not mutate the input date', () => {
    const after = utc('2024-01-01T10:15:30Z');
    nextRun('0 0 1 1 *', after);
    expect(after.toISOString()).toBe('2024-01-01T10:15:30.000Z');
  });
});
