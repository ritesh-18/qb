import { describe, it, expect } from 'vitest';
import { asteroidCollision, robotCollisions } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute force: find any adjacent (right-mover, left-mover) pair, resolve it, repeat. O(n²).
function bruteAsteroids(input: number[]): number[] {
  const a = [...input];
  for (;;) {
    const i = a.findIndex((x, k) => x > 0 && k + 1 < a.length && a[k + 1]! < 0);
    if (i === -1) return a;
    const l = a[i]!;
    const r = -a[i + 1]!;
    if (l > r) a.splice(i + 1, 1);
    else if (l < r) a.splice(i, 1);
    else a.splice(i, 2);
  }
}

function bruteRobots(positions: number[], healths: number[], directions: string): number[] {
  const robots = positions
    .map((p, i) => ({ p, i, h: healths[i]!, d: directions[i]! }))
    .sort((x, y) => x.p - y.p);
  for (;;) {
    const k = robots.findIndex((r, idx) => r.d === 'R' && idx + 1 < robots.length && robots[idx + 1]!.d === 'L');
    if (k === -1) break;
    const a = robots[k]!;
    const b = robots[k + 1]!;
    if (a.h > b.h) {
      a.h--;
      robots.splice(k + 1, 1);
    } else if (a.h < b.h) {
      b.h--;
      robots.splice(k, 1);
    } else robots.splice(k, 2);
  }
  return robots.sort((x, y) => x.i - y.i).map((r) => r.h);
}

describe('L1 · asteroid collision', () => {
  it('solves the standard examples', () => {
    expect(asteroidCollision([5, 10, -5])).toEqual([5, 10]);
    expect(asteroidCollision([8, -8])).toEqual([]);
    expect(asteroidCollision([10, 2, -5])).toEqual([10]);
  });

  it('never collides when moving apart or in the same direction', () => {
    expect(asteroidCollision([-2, -1, 1, 2])).toEqual([-2, -1, 1, 2]);
    expect(asteroidCollision([1, 2, 3])).toEqual([1, 2, 3]);
    expect(asteroidCollision([-3, -2])).toEqual([-3, -2]);
  });

  it('a big left-mover can destroy a whole run', () => {
    expect(asteroidCollision([1, 2, 3, -10])).toEqual([-10]);
    expect(asteroidCollision([-1, 1, 2, -3, 5])).toEqual([-1, -3, 5]);
  });

  it('handles empty input, one asteroid and zero', () => {
    expect(asteroidCollision([])).toEqual([]);
    expect(asteroidCollision([-4])).toEqual([-4]);
    expect(() => asteroidCollision([1, 0, -1])).toThrow(RangeError);
  });
});

describe('L2 · O(n) with a stack', () => {
  it('matches a brute-force reference on 500 random inputs', () => {
    const rnd = mulberry32(29);
    for (let t = 0; t < 500; t++) {
      const n = Math.floor(rnd() * 20);
      const a = Array.from({ length: n }, () => (1 + Math.floor(rnd() * 6)) * (rnd() < 0.5 ? -1 : 1));
      expect(asteroidCollision(a)).toEqual(bruteAsteroids(a));
    }
  });

  it('100,000 right-movers then one huge left-mover run quickly', () => {
    const n = 100_000;
    const a = [...Array.from({ length: n }, (_, i) => (i % 100) + 1), -1_000_000];
    const start = performance.now();
    expect(asteroidCollision(a)).toEqual([-1_000_000]);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('200,000 alternating equal pairs all explode quickly', () => {
    const a: number[] = [];
    for (let i = 0; i < 100_000; i++) a.push(7, -7);
    const start = performance.now();
    expect(asteroidCollision(a)).toEqual([]);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('handles very large sizes', () => {
    expect(asteroidCollision([Number.MAX_SAFE_INTEGER, -(Number.MAX_SAFE_INTEGER - 1)])).toEqual([
      Number.MAX_SAFE_INTEGER,
    ]);
  });
});

describe('L3 · robot collisions', () => {
  it('solves the standard examples', () => {
    expect(robotCollisions([5, 4, 3, 2, 1], [2, 17, 9, 15, 10], 'RRRRR')).toEqual([2, 17, 9, 15, 10]);
    expect(robotCollisions([3, 5, 2, 6], [10, 10, 15, 12], 'RLRL')).toEqual([14]);
    expect(robotCollisions([1, 2, 5, 6], [10, 10, 11, 11], 'RLRL')).toEqual([]);
  });

  it('the winner loses one health per fight', () => {
    // R(5) meets L(2): R wins with 4, then meets L(3): R wins with 3, then L(4) wins with 3.
    expect(robotCollisions([1, 2, 3, 4], [5, 2, 3, 4], 'RLLL')).toEqual([3]);
  });

  it('returns survivors in input order, not position order', () => {
    expect(robotCollisions([10, 1], [3, 4], 'RL')).toEqual([3, 4]);
    expect(robotCollisions([10, 1, 5], [1, 2, 9], 'LRL')).toEqual([1, 8]);
  });

  it('matches a brute-force simulation on 300 random inputs', () => {
    const rnd = mulberry32(2903);
    for (let t = 0; t < 300; t++) {
      const n = Math.floor(rnd() * 12);
      const set = new Set<number>();
      while (set.size < n) set.add(Math.floor(rnd() * 100));
      const positions = [...set];
      const healths = positions.map(() => 1 + Math.floor(rnd() * 5));
      const directions = positions.map(() => (rnd() < 0.5 ? 'L' : 'R')).join('');
      expect(robotCollisions(positions, healths, directions)).toEqual(bruteRobots(positions, healths, directions));
    }
  });

  it('100,000 robots run quickly', () => {
    const rnd = mulberry32(2904);
    const n = 100_000;
    const positions = Array.from({ length: n }, (_, i) => n - i);
    const healths = positions.map(() => 1 + Math.floor(rnd() * 1000));
    const directions = positions.map((_, i) => (i < n / 2 ? 'L' : 'R')).join('');
    const start = performance.now();
    const out = robotCollisions(positions, healths, directions);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out.length).toBeLessThanOrEqual(n);
  });
});
