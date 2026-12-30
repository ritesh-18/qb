import { describe, it, expect } from 'vitest';
import { Leaderboard } from '../src/index';

const DAY = 86_400_000;

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

describe('L1 · addScore, top, rank', () => {
  it('accumulates scores and returns the new total', () => {
    const lb = new Leaderboard();
    expect(lb.addScore('asha', 10)).toBe(10);
    expect(lb.addScore('asha', 5)).toBe(15);
    expect(lb.score('asha')).toBe(15);
    expect(lb.score('nobody')).toBeUndefined();
    expect(lb.size).toBe(1);
  });

  it('top(k) returns the best players, highest first, with 1-based ranks', () => {
    const lb = new Leaderboard();
    lb.addScore('a', 30);
    lb.addScore('b', 50);
    lb.addScore('c', 10);
    lb.addScore('d', 40);
    expect(lb.top(3)).toEqual([
      { player: 'b', score: 50, rank: 1 },
      { player: 'd', score: 40, rank: 2 },
      { player: 'a', score: 30, rank: 3 },
    ]);
    expect(lb.top(10)).toHaveLength(4);
    expect(lb.top(0)).toEqual([]);
  });

  it('rank reflects score changes, including negative points', () => {
    const lb = new Leaderboard();
    lb.addScore('a', 10);
    lb.addScore('b', 20);
    expect(lb.rank('a')).toBe(2);
    lb.addScore('a', 15);
    expect(lb.rank('a')).toBe(1);
    lb.addScore('a', -100);
    expect(lb.rank('a')).toBe(2);
    expect(lb.rank('ghost')).toBeUndefined();
  });

  it('rejects invalid input', () => {
    const lb = new Leaderboard();
    expect(() => lb.addScore('a', Number.NaN)).toThrow(RangeError);
    expect(() => lb.addScore('a', Infinity)).toThrow(RangeError);
    expect(() => lb.top(-1)).toThrow(RangeError);
  });
});

describe('L2 · ties and O(log n)', () => {
  it('on equal scores, whoever reached the score first ranks higher', () => {
    const clock = fakeClock(1000);
    const lb = new Leaderboard({ now: clock.now });
    lb.addScore('late', 0);
    clock.advance(10);
    lb.addScore('early', 50);
    clock.advance(10);
    lb.addScore('late', 50);
    expect(lb.top(2).map((e) => e.player)).toEqual(['early', 'late']);
    expect(lb.rank('late')).toBe(2);
  });

  it('reaching a score again resets the achievement time', () => {
    const clock = fakeClock();
    const lb = new Leaderboard({ now: clock.now });
    lb.addScore('a', 50);
    clock.advance(1);
    lb.addScore('b', 50);
    clock.advance(1);
    lb.addScore('a', 1);
    lb.addScore('a', -1); // back to 50, but later than b
    expect(lb.top(2).map((e) => e.player)).toEqual(['b', 'a']);
  });

  it('updates at the same timestamp are ordered by update order', () => {
    const lb = new Leaderboard({ now: () => 0 });
    lb.addScore('x', 5);
    lb.addScore('y', 5);
    lb.addScore('z', 5);
    expect(lb.top(3).map((e) => [e.player, e.rank])).toEqual([['x', 1], ['y', 2], ['z', 3]]);
  });

  it('remove takes a player out of the ranking', () => {
    const lb = new Leaderboard();
    lb.addScore('a', 3);
    lb.addScore('b', 2);
    lb.addScore('c', 1);
    expect(lb.remove('a')).toBe(true);
    expect(lb.remove('a')).toBe(false);
    expect(lb.rank('c')).toBe(2);
    expect(lb.size).toBe(2);
  });

  it('handles 50k updates and rank queries quickly', () => {
    let t = 0;
    const lb = new Leaderboard({ now: () => t++ });
    const start = performance.now();
    for (let i = 0; i < 50_000; i++) {
      lb.addScore(`p${i % 20_000}`, (i * 7919) % 1000);
      lb.rank(`p${(i * 31) % 20_000}`);
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(lb.size).toBe(20_000);
    const top = lb.top(5);
    for (let i = 1; i < top.length; i++) expect(top[i - 1]!.score).toBeGreaterThanOrEqual(top[i]!.score);
  });
});

describe('L3 · time windows and around-me', () => {
  it('daily board only counts points scored today (UTC)', () => {
    const clock = fakeClock(10 * DAY + 1000);
    const lb = new Leaderboard({ now: clock.now });
    lb.addScore('a', 100);
    lb.addScore('b', 20);
    clock.advance(DAY);
    lb.addScore('b', 5);
    expect(lb.top(5, 'day')).toEqual([{ player: 'b', score: 5, rank: 1 }]);
    expect(lb.score('a', 'day')).toBeUndefined();
    expect(lb.top(5, 'all').map((e) => e.player)).toEqual(['a', 'b']);
  });

  it('weekly board resets on Monday 00:00 UTC', () => {
    // 1970-01-05 was a Monday, so day 4 is the start of a week.
    const clock = fakeClock(4 * DAY + 5 * DAY); // Saturday
    const lb = new Leaderboard({ now: clock.now });
    lb.addScore('a', 10);
    clock.advance(DAY); // Sunday, same week
    lb.addScore('a', 5);
    expect(lb.score('a', 'week')).toBe(15);
    clock.advance(DAY); // Monday, new week
    expect(lb.top(10, 'week')).toEqual([]);
    lb.addScore('a', 1);
    expect(lb.score('a', 'week')).toBe(1);
    expect(lb.score('a')).toBe(16);
  });

  it('around(player, n) returns up to n entries above and below', () => {
    const lb = new Leaderboard();
    for (let i = 1; i <= 10; i++) lb.addScore(`p${i}`, i * 10); // p10 is rank 1
    expect(lb.around('p5', 2).map((e) => [e.player, e.rank])).toEqual([
      ['p7', 4], ['p6', 5], ['p5', 6], ['p4', 7], ['p3', 8],
    ]);
  });

  it('around clips at the top and bottom, and is empty for unknown players', () => {
    const lb = new Leaderboard();
    lb.addScore('a', 3);
    lb.addScore('b', 2);
    lb.addScore('c', 1);
    expect(lb.around('a', 5).map((e) => e.player)).toEqual(['a', 'b', 'c']);
    expect(lb.around('c', 0).map((e) => e.player)).toEqual(['c']);
    expect(lb.around('zzz', 2)).toEqual([]);
  });

  it('around and rank work per period', () => {
    const clock = fakeClock(0);
    const lb = new Leaderboard({ now: clock.now });
    lb.addScore('old', 1000);
    clock.advance(DAY);
    lb.addScore('x', 3);
    lb.addScore('y', 2);
    expect(lb.rank('y', 'day')).toBe(2);
    expect(lb.rank('y')).toBe(3);
    expect(lb.around('x', 1, 'day').map((e) => e.player)).toEqual(['x', 'y']);
  });
});
