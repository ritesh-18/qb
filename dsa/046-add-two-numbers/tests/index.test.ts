import { describe, it, expect } from 'vitest';
import { ListNode, fromArray, toArray, addTwoNumbers, addTwoNumbersForward, multiplyTwoNumbers } from '../src/index';

// Seeded random generator so every run sees the same "random" inputs.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random number as digits, most-significant first, no leading zero (unless it's just 0). */
function randomDigits(rnd: () => number, len: number): number[] {
  const d = Array.from({ length: len }, () => Math.floor(rnd() * 10));
  if (len > 1 && d[0] === 0) d[0] = 1 + Math.floor(rnd() * 9);
  return d;
}

// Brute-force reference: let BigInt do the arithmetic.
const big = (msbFirst: number[]) => BigInt(msbFirst.join(''));
const digitsOf = (n: bigint) => String(n).split('').map(Number); // msb first

function nodesOf(head: ListNode | null): Set<ListNode> {
  const s = new Set<ListNode>();
  for (let n = head; n; n = n.next) s.add(n);
  return s;
}

describe('L1 · add, least-significant digit first', () => {
  it('adds 342 + 465 = 807', () => {
    expect(toArray(addTwoNumbers(fromArray([2, 4, 3]), fromArray([5, 6, 4])))).toEqual([7, 0, 8]);
  });

  it('carries through a long chain and adds a new digit', () => {
    expect(toArray(addTwoNumbers(fromArray([9, 9, 9, 9]), fromArray([1])))).toEqual([0, 0, 0, 0, 1]);
    expect(toArray(addTwoNumbers(fromArray([5]), fromArray([5])))).toEqual([0, 1]);
  });

  it('handles zero', () => {
    expect(toArray(addTwoNumbers(fromArray([0]), fromArray([0])))).toEqual([0]);
    expect(toArray(addTwoNumbers(fromArray([0]), fromArray([7, 3])))).toEqual([7, 3]);
  });

  it('builds new nodes and leaves both inputs unchanged', () => {
    const a = fromArray([9, 9, 1]);
    const b = fromArray([1, 2]);
    const result = addTwoNumbers(a, b);
    expect(toArray(a)).toEqual([9, 9, 1]);
    expect(toArray(b)).toEqual([1, 2]);
    const inputs = new Set([...nodesOf(a), ...nodesOf(b)]);
    for (const n of nodesOf(result)) expect(inputs.has(n)).toBe(false);
  });

  it('matches BigInt on 300 random pairs', () => {
    const rnd = mulberry32(46);
    for (let t = 0; t < 300; t++) {
      const x = randomDigits(rnd, 1 + Math.floor(rnd() * 40));
      const y = randomDigits(rnd, 1 + Math.floor(rnd() * 40));
      const got = toArray(addTwoNumbers(fromArray([...x].reverse()), fromArray([...y].reverse())));
      expect(got).toEqual(digitsOf(big(x) + big(y)).reverse());
    }
  });
});

describe('L2 · add, most-significant digit first', () => {
  it('adds 7243 + 564 = 7807', () => {
    expect(toArray(addTwoNumbersForward(fromArray([7, 2, 4, 3]), fromArray([5, 6, 4])))).toEqual([7, 8, 0, 7]);
  });

  it('a final carry becomes a new head digit', () => {
    expect(toArray(addTwoNumbersForward(fromArray([9, 9]), fromArray([1])))).toEqual([1, 0, 0]);
    expect(toArray(addTwoNumbersForward(fromArray([0]), fromArray([0])))).toEqual([0]);
  });

  it('matches BigInt on random pairs and does not change the inputs', () => {
    const rnd = mulberry32(4646);
    for (let t = 0; t < 300; t++) {
      const x = randomDigits(rnd, 1 + Math.floor(rnd() * 50));
      const y = randomDigits(rnd, 1 + Math.floor(rnd() * 50));
      const a = fromArray(x);
      const b = fromArray(y);
      expect(toArray(addTwoNumbersForward(a, b))).toEqual(digitsOf(big(x) + big(y)));
      expect(toArray(a)).toEqual(x);
      expect(toArray(b)).toEqual(y);
    }
  });

  it('adds two 100,000-digit numbers quickly (no recursion)', () => {
    const rnd = mulberry32(7);
    const x = randomDigits(rnd, 100_000);
    const y = [9, ...Array.from({ length: 99_999 }, () => 9)];
    const a = fromArray(x);
    const b = fromArray(y);
    const start = performance.now();
    const out = toArray(addTwoNumbersForward(a, b));
    expect(performance.now() - start).toBeLessThan(1500);
    // x + (10^100000 - 1) = x - 1 + 10^100000, so the answer has 100,001 digits starting with 1.
    expect(out.length).toBe(100_001);
    expect(out[0]).toBe(1);
  });
});

describe('L3 · multiply, least-significant digit first', () => {
  it('multiplies 123 × 456 = 56088', () => {
    expect(toArray(multiplyTwoNumbers(fromArray([3, 2, 1]), fromArray([6, 5, 4])))).toEqual([8, 8, 0, 6, 5]);
  });

  it('anything times zero is a single 0', () => {
    expect(toArray(multiplyTwoNumbers(fromArray([0]), fromArray([5, 4, 3])))).toEqual([0]);
    expect(toArray(multiplyTwoNumbers(fromArray([9, 9, 9]), fromArray([0])))).toEqual([0]);
  });

  it('handles carries that grow the length: 99 × 99 = 9801', () => {
    expect(toArray(multiplyTwoNumbers(fromArray([9, 9]), fromArray([9, 9])))).toEqual([1, 0, 8, 9]);
    expect(toArray(multiplyTwoNumbers(fromArray([1]), fromArray([7])))).toEqual([7]);
  });

  it('matches BigInt on random pairs and leaves the inputs unchanged', () => {
    const rnd = mulberry32(464646);
    for (let t = 0; t < 200; t++) {
      const x = randomDigits(rnd, 1 + Math.floor(rnd() * 30));
      const y = randomDigits(rnd, 1 + Math.floor(rnd() * 30));
      const a = fromArray([...x].reverse());
      const b = fromArray([...y].reverse());
      expect(toArray(multiplyTwoNumbers(a, b))).toEqual(digitsOf(big(x) * big(y)).reverse());
      expect(toArray(a)).toEqual([...x].reverse());
      expect(toArray(b)).toEqual([...y].reverse());
    }
  });
});
