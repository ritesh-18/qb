import { describe, it, expect } from 'vitest';
import { carFleet, collisionTimes } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute force: a car leads a fleet if it arrives strictly later than every car ahead of it. O(n²).
function bruteFleet(target: number, position: number[], speed: number[]): number {
  let fleets = 0;
  for (let i = 0; i < position.length; i++) {
    const ti = (target - position[i]!) / speed[i]!;
    let blocked = false;
    for (let j = 0; j < position.length; j++) {
      if (position[j]! > position[i]! && (target - position[j]!) / speed[j]! >= ti) blocked = true;
    }
    if (!blocked) fleets++;
  }
  return fleets;
}

// Brute force for L3: the car ahead moves along the lower envelope min_j (x_j + v_j t),
// so car i first hits it at the earliest meeting time with any slower car ahead. O(n²).
function bruteCollisions(cars: Array<[number, number]>): number[] {
  return cars.map(([x, v], i) => {
    let best = Infinity;
    for (let j = i + 1; j < cars.length; j++) {
      const [xj, vj] = cars[j]!;
      if (v > vj) best = Math.min(best, (xj - x) / (v - vj));
    }
    return best === Infinity ? -1 : best;
  });
}

function randomDistinct(rnd: () => number, n: number, max: number): number[] {
  const s = new Set<number>();
  while (s.size < n) s.add(Math.floor(rnd() * max));
  return [...s];
}

describe('L1 · count fleets', () => {
  it('solves the standard example', () => {
    expect(carFleet(12, [10, 8, 0, 5, 3], [2, 4, 1, 1, 3])).toBe(3);
  });

  it('handles one car and no cars', () => {
    expect(carFleet(10, [3], [3])).toBe(1);
    expect(carFleet(10, [], [])).toBe(0);
  });

  it('a car that catches up exactly at the target joins the fleet', () => {
    // Car at 0 (speed 2) and car at 5 (speed 1) both arrive at t = 5.
    expect(carFleet(10, [0, 5], [2, 1])).toBe(1);
  });

  it('faster cars ahead never merge with slower cars behind', () => {
    expect(carFleet(100, [0, 2, 4], [4, 2, 1])).toBe(1);
    expect(carFleet(100, [0, 2, 4], [1, 2, 4])).toBe(3);
  });

  it('works when the input is not sorted by position', () => {
    expect(carFleet(10, [6, 8], [3, 2])).toBe(2);
    expect(carFleet(10, [8, 6], [2, 3])).toBe(2);
  });
});

describe('L2 · O(n log n) and validation', () => {
  it('matches a brute-force reference on 300 random inputs', () => {
    const rnd = mulberry32(25);
    for (let t = 0; t < 300; t++) {
      const target = 10 + Math.floor(rnd() * 30);
      const n = Math.floor(rnd() * Math.min(12, target));
      const position = randomDistinct(rnd, n, target);
      const speed = position.map(() => 1 + Math.floor(rnd() * 5));
      expect(carFleet(target, position, speed)).toBe(bruteFleet(target, position, speed));
    }
  });

  it('throws RangeError for invalid input', () => {
    expect(() => carFleet(10, [1, 2], [1])).toThrow(RangeError);
    expect(() => carFleet(10, [1], [0])).toThrow(RangeError);
    expect(() => carFleet(10, [10], [1])).toThrow(RangeError);
    expect(() => carFleet(10, [-1], [1])).toThrow(RangeError);
    expect(() => carFleet(10, [3, 3], [1, 2])).toThrow(RangeError);
  });

  it('200,000 cars run quickly', () => {
    const rnd = mulberry32(2502);
    const n = 200_000;
    const target = 1_000_000_000;
    const position = randomDistinct(rnd, n, target);
    const speed = position.map(() => 1 + Math.floor(rnd() * 1_000_000));
    const start = performance.now();
    const fleets = carFleet(target, position, speed);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(fleets).toBeGreaterThan(0);
    expect(fleets).toBeLessThanOrEqual(n);
  });

  it('200,000 cars, every one its own fleet', () => {
    const n = 200_000;
    // Closer cars are faster, so nobody catches anybody.
    const position = Array.from({ length: n }, (_, i) => i);
    const speed = Array.from({ length: n }, (_, i) => i + 1);
    const start = performance.now();
    expect(carFleet(n, position, speed)).toBe(n);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · collision times (Car Fleet II)', () => {
  it('solves the standard examples', () => {
    const a = collisionTimes([[1, 2], [2, 1], [4, 3], [7, 2]]);
    expect(a[0]).toBeCloseTo(1, 9);
    expect(a[1]).toBe(-1);
    expect(a[2]).toBeCloseTo(3, 9);
    expect(a[3]).toBe(-1);
    const b = collisionTimes([[3, 4], [5, 4], [6, 3], [9, 1]]);
    [2, 1, 1.5, -1].forEach((x, i) => expect(b[i]).toBeCloseTo(x, 9));
  });

  it('handles empty input, one car and equal speeds', () => {
    expect(collisionTimes([])).toEqual([]);
    expect(collisionTimes([[5, 3]])).toEqual([-1]);
    expect(collisionTimes([[0, 2], [1, 2], [2, 2]])).toEqual([-1, -1, -1]);
  });

  it('a car may skip past a car ahead that merges first', () => {
    // Car 1 hits the parked car 2 at t = 1 and stops at position 7. Car 0 then reaches
    // that fleet at t = 7 / 3, much earlier than it would reach car 1's free path (t = 5).
    const out = collisionTimes([[0, 3], [5, 2], [7, 0]]);
    expect(out[1]).toBeCloseTo(1, 9);
    expect(out[0]).toBeCloseTo(7 / 3, 9);
    expect(out[2]).toBe(-1);
  });

  it('matches a brute-force reference on 300 random inputs', () => {
    const rnd = mulberry32(2503);
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rnd() * 15);
      const xs = randomDistinct(rnd, n, 60).sort((a, b) => a - b);
      const cars = xs.map((x) => [x, 1 + Math.floor(rnd() * 6)] as [number, number]);
      const got = collisionTimes(cars);
      const want = bruteCollisions(cars);
      want.forEach((w, i) => {
        if (w === -1) expect(got[i]).toBe(-1);
        else expect(got[i]).toBeCloseTo(w, 9);
      });
    }
  });

  it('100,000 cars run quickly', () => {
    const rnd = mulberry32(2504);
    const n = 100_000;
    const cars = Array.from({ length: n }, (_, i) => [i * 10, 1 + Math.floor(rnd() * 1_000_000)] as [number, number]);
    const start = performance.now();
    const out = collisionTimes(cars);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out).toHaveLength(n);
    expect(out[n - 1]).toBe(-1);
  });
});
