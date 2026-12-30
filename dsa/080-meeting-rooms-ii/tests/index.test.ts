import { describe, it, expect } from 'vitest';
import { canAttendMeetings, minMeetingRooms, assignRooms, type Interval } from '../src/index';

// Seeded random number generator (mulberry32), so every run is the same.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randInt = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
function randMeetings(r: () => number, n: number, maxStart: number, maxLen: number): Interval[] {
  return Array.from({ length: n }, () => {
    const s = randInt(r, 0, maxStart);
    return [s, s + randInt(r, 1, maxLen)] as Interval;
  });
}

// Brute-force reference: the most meetings running at any one moment. The busiest
// moment is always some meeting's start, so check every start against every meeting.
function bruteRooms(intervals: Interval[]): number {
  let best = 0;
  for (const [t] of intervals) {
    const running = intervals.filter(([s, e]) => s <= t && t < e).length;
    best = Math.max(best, running);
  }
  return best;
}

// Brute-force reference for L3: simulate with a plain array of "room free at" times.
function bruteAssign(intervals: Interval[]): number[] {
  const order = intervals.map((_, i) => i).sort((a, b) => intervals[a]![0] - intervals[b]![0] || a - b);
  const freeAt: number[] = [];
  const out = new Array<number>(intervals.length);
  for (const i of order) {
    const [s, e] = intervals[i]!;
    let r = freeAt.findIndex((t) => t <= s);
    if (r === -1) r = freeAt.length;
    freeAt[r] = e;
    out[i] = r;
  }
  return out;
}

describe('L1 · can one person attend, and how many rooms', () => {
  it('canAttendMeetings matches the worked examples', () => {
    expect(canAttendMeetings([[0, 30], [5, 10], [15, 20]])).toBe(false);
    expect(canAttendMeetings([[7, 10], [2, 4]])).toBe(true);
    expect(canAttendMeetings([[1, 5], [5, 10]])).toBe(true);
    expect(canAttendMeetings([])).toBe(true);
  });

  it('minMeetingRooms matches the worked examples', () => {
    expect(minMeetingRooms([[0, 30], [5, 10], [15, 20]])).toBe(2);
    expect(minMeetingRooms([[1, 5], [5, 10]])).toBe(1);
  });

  it('handles empty input, one meeting and identical meetings', () => {
    expect(minMeetingRooms([])).toBe(0);
    expect(minMeetingRooms([[3, 4]])).toBe(1);
    expect(minMeetingRooms([[1, 2], [1, 2], [1, 2]])).toBe(3);
  });

  it('handles unsorted input with nested meetings and negative times', () => {
    expect(minMeetingRooms([[2, 3], [-5, 10], [1, 4], [6, 7], [3, 8]])).toBe(3);
  });

  it('rejects meetings whose start is not before their end', () => {
    expect(() => minMeetingRooms([[1, 1]])).toThrow(RangeError);
    expect(() => canAttendMeetings([[5, 2]])).toThrow(RangeError);
  });

  it('does not change the caller\'s array', () => {
    const input: Interval[] = [[5, 6], [1, 9], [2, 3]];
    minMeetingRooms(input);
    canAttendMeetings(input);
    expect(input).toEqual([[5, 6], [1, 9], [2, 3]]);
  });
});

describe('L2 · O(n log n)', () => {
  it('matches a check-every-start reference on random inputs', () => {
    const r = rng(80);
    for (let trial = 0; trial < 300; trial++) {
      const input = randMeetings(r, randInt(r, 0, 25), 20, 8);
      expect(minMeetingRooms(input)).toBe(bruteRooms(input));
      expect(canAttendMeetings(input)).toBe(bruteRooms(input) <= 1);
    }
  });

  it('a back-to-back chain needs one room, a stack of overlaps needs one each', () => {
    const chain = Array.from({ length: 1000 }, (_, i) => [i, i + 1] as Interval).reverse();
    expect(minMeetingRooms(chain)).toBe(1);
    const stack = Array.from({ length: 1000 }, (_, i) => [i, 10_000] as Interval);
    expect(minMeetingRooms(stack)).toBe(1000);
  });

  it('200,000 random meetings finish well under 1.5 s', () => {
    const r = rng(800);
    const input = randMeetings(r, 200_000, 1e9, 1e6);
    const start = performance.now();
    const rooms = minMeetingRooms(input);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(rooms).toBeGreaterThan(0);
    expect(rooms).toBeLessThan(2000);
  });

  it('200,000 meetings with a known answer finish well under 1.5 s', () => {
    // Meeting i runs [i, i + 1000): at any moment, exactly 1,000 are running.
    const input = Array.from({ length: 200_000 }, (_, i) => [i, i + 1000] as Interval);
    const start = performance.now();
    expect(minMeetingRooms(input)).toBe(1000);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · assign the rooms', () => {
  it('matches the worked example', () => {
    expect(assignRooms([[0, 30], [5, 10], [15, 20], [10, 12]])).toEqual([0, 1, 1, 1]);
  });

  it('reuses the lowest-numbered free room', () => {
    // Rooms 0, 1, 2 open; room 1 frees first, then room 0. The next meetings take 0 then 1.
    const input: Interval[] = [[0, 8], [0, 4], [0, 10], [9, 12], [9, 11]];
    expect(assignRooms(input)).toEqual([0, 1, 2, 0, 1]);
  });

  it('breaks start-time ties by input order, and handles empty input', () => {
    expect(assignRooms([[1, 3], [1, 2], [1, 4]])).toEqual([0, 1, 2]);
    expect(assignRooms([])).toEqual([]);
    expect(() => assignRooms([[3, 3]])).toThrow(RangeError);
  });

  it('matches a simulation reference and uses the minimum number of rooms', () => {
    const r = rng(8000);
    for (let trial = 0; trial < 200; trial++) {
      const input = randMeetings(r, randInt(r, 0, 25), 20, 8);
      const rooms = assignRooms(input);
      expect(rooms).toEqual(bruteAssign(input));
      expect(new Set(rooms).size).toBe(bruteRooms(input));
    }
  });

  it('200,000 meetings are assigned quickly with no clashes in any room', () => {
    const r = rng(8001);
    const input = randMeetings(r, 200_000, 1e7, 5_000);
    const start = performance.now();
    const rooms = assignRooms(input);
    expect(performance.now() - start).toBeLessThan(1500);
    const byRoom = new Map<number, Interval[]>();
    rooms.forEach((room, i) => {
      if (!byRoom.has(room)) byRoom.set(room, []);
      byRoom.get(room)!.push(input[i]!);
    });
    let clashes = 0;
    for (const list of byRoom.values()) {
      list.sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < list.length; i++) if (list[i]![0] < list[i - 1]![1]) clashes++;
    }
    expect(clashes).toBe(0);
    expect(byRoom.size).toBe(minMeetingRooms(input));
  });
});
