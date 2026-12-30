import { describe, it, expect } from 'vitest';
import { MyQueue, MyStack } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('L1 · queue from two stacks', () => {
  it('is first-in, first-out', () => {
    const q = new MyQueue<number>();
    q.push(1);
    q.push(2);
    expect(q.peek()).toBe(1);
    expect(q.pop()).toBe(1);
    expect(q.empty()).toBe(false);
    expect(q.pop()).toBe(2);
    expect(q.empty()).toBe(true);
  });

  it('keeps order when pushes and pops interleave', () => {
    const q = new MyQueue<string>();
    q.push('a');
    q.push('b');
    expect(q.pop()).toBe('a');
    q.push('c'); // arrives while 'b' is waiting
    q.push('d');
    expect(q.pop()).toBe('b');
    expect(q.pop()).toBe('c');
    q.push('e');
    expect(q.pop()).toBe('d');
    expect(q.pop()).toBe('e');
  });

  it('tracks size and peek does not remove', () => {
    const q = new MyQueue<number>();
    expect(q.size).toBe(0);
    q.push(5);
    q.push(6);
    expect(q.peek()).toBe(5);
    expect(q.peek()).toBe(5);
    expect(q.size).toBe(2);
  });

  it('throws RangeError when empty', () => {
    const q = new MyQueue<number>();
    expect(() => q.pop()).toThrow(RangeError);
    expect(() => q.peek()).toThrow(RangeError);
    q.push(1);
    q.pop();
    expect(() => q.pop()).toThrow(RangeError);
  });
});

describe('L2 · amortised O(1)', () => {
  it('matches a plain array queue on 5,000 random operations', () => {
    const rnd = mulberry32(30);
    const q = new MyQueue<number>();
    const ref: number[] = [];
    for (let i = 0; i < 5000; i++) {
      const r = rnd();
      if (r < 0.5 || ref.length === 0) {
        q.push(i);
        ref.push(i);
      } else if (r < 0.8) {
        expect(q.pop()).toBe(ref.shift());
      } else {
        expect(q.peek()).toBe(ref[0]);
      }
      expect(q.size).toBe(ref.length);
      expect(q.empty()).toBe(ref.length === 0);
    }
  });

  it('stores any value type, including undefined-like values', () => {
    const q = new MyQueue<number | null>();
    q.push(0);
    q.push(null);
    expect(q.pop()).toBe(0);
    expect(q.pop()).toBeNull();
    expect(q.empty()).toBe(true);
  });

  it('150,000 pushes then alternating peek, pop and push run quickly', () => {
    const q = new MyQueue<number>();
    const start = performance.now();
    for (let i = 0; i < 150_000; i++) q.push(i);
    let expected = 0;
    let wrong = 0;
    // Moving every item back and forth on each operation would be about 150,000² steps.
    // Plain comparisons inside the timed loop: expect() itself is too slow to call 300k times here.
    for (let i = 0; i < 150_000; i++) {
      if (q.peek() !== expected) wrong++;
      if (q.pop() !== expected++) wrong++;
      q.push(150_000 + i);
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(wrong).toBe(0);
    expect(q.size).toBe(150_000);
  });

  it('1,000,000 mixed operations run quickly', () => {
    const q = new MyQueue<number>();
    const start = performance.now();
    let popped = 0;
    for (let i = 0; i < 500_000; i++) {
      q.push(i);
      if (i % 2 === 1) {
        q.pop();
        popped++;
      }
    }
    for (let i = 0; i < 250_000; i++) q.pop();
    expect(q.size).toBe(500_000 - popped - 250_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · stack from a queue', () => {
  it('is last-in, first-out', () => {
    const s = new MyStack<number>();
    s.push(1);
    s.push(2);
    s.push(3);
    expect(s.top()).toBe(3);
    expect(s.pop()).toBe(3);
    expect(s.pop()).toBe(2);
    expect(s.empty()).toBe(false);
    expect(s.pop()).toBe(1);
    expect(s.empty()).toBe(true);
  });

  it('keeps order when pushes and pops interleave', () => {
    const s = new MyStack<string>();
    s.push('a');
    s.push('b');
    expect(s.pop()).toBe('b');
    s.push('c');
    expect(s.top()).toBe('c');
    expect(s.size).toBe(2);
    expect(s.pop()).toBe('c');
    expect(s.pop()).toBe('a');
  });

  it('throws RangeError when empty', () => {
    const s = new MyStack<number>();
    expect(() => s.pop()).toThrow(RangeError);
    expect(() => s.top()).toThrow(RangeError);
  });

  it('matches a plain array stack on 3,000 random operations', () => {
    const rnd = mulberry32(3003);
    const s = new MyStack<number>();
    const ref: number[] = [];
    for (let i = 0; i < 3000; i++) {
      const r = rnd();
      if (r < 0.5 || ref.length === 0) {
        s.push(i);
        ref.push(i);
      } else if (r < 0.8) {
        expect(s.pop()).toBe(ref.pop());
      } else {
        expect(s.top()).toBe(ref[ref.length - 1]);
      }
      expect(s.size).toBe(ref.length);
    }
  });
});
