import { describe, it, expect } from 'vitest';
import { leastInterval, schedule } from '../src/index';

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
const randTasks = (r: () => number, len: number, labels: number) =>
  Array.from({ length: len }, () => String.fromCharCode(65 + randInt(r, 0, labels - 1)));

// Brute-force reference: try every choice in every slot (depth-first search
// over remaining counts and cooldowns). Only for tiny inputs.
function bruteLeast(tasks: string[], n: number): number {
  const labels = [...new Set(tasks)];
  const left = labels.map((l) => tasks.filter((t) => t === l).length);
  const lastRun = labels.map(() => -Infinity);
  let best = Infinity;
  const total = tasks.length;
  function go(time: number, done: number): void {
    if (time >= best) return;
    if (done === total) {
      best = time;
      return;
    }
    let ranSomething = false;
    for (let i = 0; i < labels.length; i++) {
      if (left[i]! > 0 && time - lastRun[i]! > n) {
        ranSomething = true;
        const prev = lastRun[i]!;
        left[i]!--;
        lastRun[i] = time;
        go(time + 1, done + 1);
        left[i]!++;
        lastRun[i] = prev;
      }
    }
    if (!ranSomething) go(time + 1, done); // forced idle
  }
  go(0, 0);
  return total === 0 ? 0 : best;
}

// Checks every rule of L3: same tasks, cooldown respected, no trailing idle.
function expectValidSchedule(tasks: string[], n: number, out: (string | null)[]): void {
  const want = new Map<string, number>();
  for (const t of tasks) want.set(t, (want.get(t) ?? 0) + 1);
  const got = new Map<string, number>();
  const last = new Map<string, number>();
  let cooldownViolations = 0;
  out.forEach((label, i) => {
    if (label === null) return;
    got.set(label, (got.get(label) ?? 0) + 1);
    const prev = last.get(label);
    if (prev !== undefined && i - prev <= n) cooldownViolations++;
    last.set(label, i);
  });
  expect(got).toEqual(want);
  expect(cooldownViolations).toBe(0);
  if (out.length > 0) expect(out[out.length - 1]).not.toBeNull();
}

describe('L1 · shortest total time', () => {
  it('matches the worked examples', () => {
    expect(leastInterval(['A', 'A', 'A', 'B', 'B', 'B'], 2)).toBe(8);
    expect(leastInterval(['A', 'A', 'A', 'B', 'B', 'B'], 0)).toBe(6);
    expect(leastInterval(['A', 'C', 'A', 'B', 'D', 'B'], 1)).toBe(6);
  });

  it('handles empty and single-task lists', () => {
    expect(leastInterval([], 3)).toBe(0);
    expect(leastInterval(['X'], 100)).toBe(1);
  });

  it('one label repeated needs idle gaps', () => {
    expect(leastInterval(['A', 'A', 'A'], 2)).toBe(7); // A _ _ A _ _ A
  });

  it('enough different tasks fill every gap', () => {
    const tasks = ['A', 'A', 'A', 'B', 'C', 'D', 'E', 'F', 'G'];
    expect(leastInterval(tasks, 2)).toBe(9);
  });

  it('works with multi-character labels', () => {
    expect(leastInterval(['email', 'email', 'sms'], 1)).toBe(3);
  });

  it('rejects a negative or fractional n', () => {
    expect(() => leastInterval(['A'], -1)).toThrow(RangeError);
    expect(() => leastInterval(['A'], 1.5)).toThrow(RangeError);
  });
});

describe('L2 · O(T) even with huge cooldowns', () => {
  it('matches an exhaustive search on small random inputs', () => {
    const r = rng(75);
    for (let trial = 0; trial < 120; trial++) {
      const tasks = randTasks(r, randInt(r, 0, 7), randInt(r, 1, 3));
      const n = randInt(r, 0, 3);
      expect(leastInterval(tasks, n)).toBe(bruteLeast(tasks, n));
    }
  });

  it('n = 1e9 gives an exact answer around 1e14', () => {
    const tasks = [...Array(100_000).fill('A'), 'B', 'C'];
    // (100,000 - 1) blocks of (1e9 + 1) slots, then the last A.
    expect(leastInterval(tasks, 1e9)).toBe(99_999 * (1e9 + 1) + 1);
  });

  it('100,000 tasks with n = 1e9 finish well under 1.5 s', () => {
    const r = rng(750);
    const tasks = randTasks(r, 100_000, 26);
    const start = performance.now();
    const got = leastInterval(tasks, 1e9);
    expect(performance.now() - start).toBeLessThan(1500);
    const counts = new Map<string, number>();
    for (const t of tasks) counts.set(t, (counts.get(t) ?? 0) + 1);
    const max = Math.max(...counts.values());
    const ties = [...counts.values()].filter((c) => c === max).length;
    expect(got).toBe((max - 1) * (1e9 + 1) + ties);
  });

  it('100,000 distinct labels need no idle time', () => {
    const tasks = Array.from({ length: 100_000 }, (_, i) => `job-${i}`);
    const start = performance.now();
    expect(leastInterval(tasks, 50_000)).toBe(100_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · produce the schedule', () => {
  it('produces a valid minimum schedule for the worked example', () => {
    const tasks = ['A', 'A', 'A', 'B', 'B', 'B'];
    const out = schedule(tasks, 2);
    expect(out).toHaveLength(8);
    expectValidSchedule(tasks, 2, out);
  });

  it('handles empty input and n = 0', () => {
    expect(schedule([], 4)).toEqual([]);
    const tasks = ['B', 'A', 'B'];
    const out = schedule(tasks, 0);
    expect(out).toHaveLength(3);
    expectValidSchedule(tasks, 0, out);
  });

  it('inserts idle slots when nothing else can run', () => {
    expect(schedule(['A', 'A'], 3)).toEqual(['A', null, null, null, 'A']);
  });

  it('rejects an invalid n', () => {
    expect(() => schedule(['A'], -2)).toThrow(RangeError);
  });

  it('random inputs give valid schedules of the minimum length', () => {
    const r = rng(7500);
    for (let trial = 0; trial < 150; trial++) {
      const tasks = randTasks(r, randInt(r, 0, 40), randInt(r, 1, 6));
      const n = randInt(r, 0, 5);
      const out = schedule(tasks, n);
      expectValidSchedule(tasks, n, out);
      expect(out.length).toBe(leastInterval(tasks, n));
    }
  });

  it('a 100,000-task schedule is valid and fast', () => {
    const r = rng(7501);
    const tasks = randTasks(r, 100_000, 26);
    const start = performance.now();
    const out = schedule(tasks, 3);
    expect(performance.now() - start).toBeLessThan(1500);
    expectValidSchedule(tasks, 3, out);
    expect(out.length).toBe(leastInterval(tasks, 3));
  });
});
