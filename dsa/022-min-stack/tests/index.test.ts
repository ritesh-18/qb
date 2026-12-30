import { describe, it, expect } from 'vitest';
import { MinStack, MinQueue } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('L1 · MinStack basics', () => {
  it('tracks push, top, getMin and pop', () => {
    const s = new MinStack();
    s.push(-2);
    s.push(0);
    s.push(-3);
    expect(s.getMin()).toBe(-3);
    expect(s.pop()).toBe(-3);
    expect(s.top()).toBe(0);
    expect(s.getMin()).toBe(-2);
    expect(s.size).toBe(2);
  });

  it('restores the previous minimum after popping it', () => {
    const s = new MinStack();
    for (const x of [5, 3, 7, 1, 8]) s.push(x);
    expect(s.getMin()).toBe(1);
    s.pop();
    s.pop();
    expect(s.getMin()).toBe(3);
    s.pop();
    s.pop();
    expect(s.getMin()).toBe(5);
  });

  it('works with a single element', () => {
    const s = new MinStack();
    s.push(42);
    expect(s.top()).toBe(42);
    expect(s.getMin()).toBe(42);
    expect(s.pop()).toBe(42);
    expect(s.size).toBe(0);
  });

  it('throws RangeError on an empty stack', () => {
    const s = new MinStack();
    expect(() => s.pop()).toThrow(RangeError);
    expect(() => s.top()).toThrow(RangeError);
    expect(() => s.getMin()).toThrow(RangeError);
  });
});

describe('L2 · O(1) everything, duplicates and extremes', () => {
  it('keeps the minimum when the minimum value is pushed twice', () => {
    const s = new MinStack();
    s.push(2);
    s.push(1);
    s.push(1);
    s.pop();
    expect(s.getMin()).toBe(1);
    s.pop();
    expect(s.getMin()).toBe(2);
  });

  it('handles very large and very small numbers', () => {
    const s = new MinStack();
    s.push(Number.MAX_SAFE_INTEGER);
    s.push(-Number.MAX_SAFE_INTEGER);
    expect(s.getMin()).toBe(-Number.MAX_SAFE_INTEGER);
    s.pop();
    expect(s.getMin()).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('matches a brute-force reference on 5,000 random operations', () => {
    const rnd = mulberry32(22);
    const s = new MinStack();
    const ref: number[] = [];
    for (let i = 0; i < 5000; i++) {
      const r = rnd();
      if (r < 0.55 || ref.length === 0) {
        const x = Math.floor(rnd() * 21) - 10;
        s.push(x);
        ref.push(x);
      } else if (r < 0.8) {
        expect(s.pop()).toBe(ref.pop());
      } else {
        expect(s.getMin()).toBe(Math.min(...ref));
        expect(s.top()).toBe(ref[ref.length - 1]);
      }
      expect(s.size).toBe(ref.length);
    }
  });

  it('300,000 operations with getMin after each finish quickly', () => {
    const s = new MinStack();
    const start = performance.now();
    let sum = 0;
    // A decreasing then increasing run keeps the stack deep, so a scanning getMin is O(n²).
    for (let i = 0; i < 150_000; i++) {
      s.push(150_000 - i);
      sum += s.getMin();
    }
    for (let i = 0; i < 150_000; i++) {
      sum += s.getMin();
      s.pop();
    }
    expect(sum).toBeGreaterThan(0);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · MinQueue', () => {
  it('is first-in, first-out', () => {
    const q = new MinQueue();
    q.enqueue(1);
    q.enqueue(2);
    q.enqueue(3);
    expect(q.front()).toBe(1);
    expect(q.dequeue()).toBe(1);
    expect(q.dequeue()).toBe(2);
    q.enqueue(4);
    expect(q.dequeue()).toBe(3);
    expect(q.dequeue()).toBe(4);
    expect(q.size).toBe(0);
  });

  it('getMin changes as the oldest item leaves', () => {
    const q = new MinQueue();
    for (const x of [1, 5, 3]) q.enqueue(x);
    expect(q.getMin()).toBe(1);
    q.dequeue();
    expect(q.getMin()).toBe(3);
    q.enqueue(0);
    expect(q.getMin()).toBe(0);
  });

  it('throws RangeError when empty', () => {
    const q = new MinQueue();
    expect(() => q.dequeue()).toThrow(RangeError);
    expect(() => q.front()).toThrow(RangeError);
    expect(() => q.getMin()).toThrow(RangeError);
  });

  it('matches a brute-force reference on random operations', () => {
    const rnd = mulberry32(2203);
    const q = new MinQueue();
    const ref: number[] = [];
    for (let i = 0; i < 5000; i++) {
      const r = rnd();
      if (r < 0.5 || ref.length === 0) {
        const x = Math.floor(rnd() * 41) - 20;
        q.enqueue(x);
        ref.push(x);
      } else if (r < 0.75) {
        expect(q.dequeue()).toBe(ref.shift());
      } else {
        expect(q.getMin()).toBe(Math.min(...ref));
        expect(q.front()).toBe(ref[0]);
      }
      expect(q.size).toBe(ref.length);
    }
  });

  it('sliding-window minimum over 200,000 values runs quickly', () => {
    const rnd = mulberry32(7);
    const n = 200_000;
    const k = 1000;
    const q = new MinQueue();
    const start = performance.now();
    let checks = 0;
    for (let i = 0; i < n; i++) {
      q.enqueue(Math.floor(rnd() * 1e9));
      if (q.size > k) q.dequeue();
      if (q.getMin() >= 0) checks++;
    }
    expect(checks).toBe(n);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
