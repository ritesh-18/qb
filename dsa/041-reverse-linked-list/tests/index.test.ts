import { describe, it, expect } from 'vitest';
import { ListNode, fromArray, toArray, reverseList, reverseBetween, isPalindrome } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute-force references on plain arrays.
function refBetween(a: number[], left: number, right: number): number[] {
  const r = Math.min(right, a.length);
  if (left > a.length) return [...a];
  return [...a.slice(0, left - 1), ...a.slice(left - 1, r).reverse(), ...a.slice(r)];
}
function refPalindrome(a: number[]): boolean {
  return a.join(',') === [...a].reverse().join(',');
}

function nodesOf(head: ListNode | null): ListNode[] {
  const out: ListNode[] = [];
  for (let n = head; n; n = n.next) out.push(n);
  return out;
}
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const randomArray = (rnd: () => number, maxLen: number, maxAbs: number) =>
  Array.from({ length: Math.floor(rnd() * (maxLen + 1)) }, () => Math.floor(rnd() * (2 * maxAbs + 1)) - maxAbs);

describe('L1 · reverse the whole list', () => {
  it('reverses a normal list', () => {
    expect(toArray(reverseList(fromArray([1, 2, 3, 4, 5])))).toEqual([5, 4, 3, 2, 1]);
  });

  it('handles empty, one and two nodes', () => {
    expect(reverseList(null)).toBeNull();
    expect(toArray(reverseList(fromArray([7])))).toEqual([7]);
    expect(toArray(reverseList(fromArray([1, 2])))).toEqual([2, 1]);
  });

  it('reuses the same node objects (relinks, does not copy)', () => {
    const head = fromArray([10, -3, 10, 0]);
    const before = nodesOf(head);
    const after = nodesOf(reverseList(head));
    expect(after).toEqual([...before].reverse());
    expect(after[0]).toBe(before[3]);
    expect(after[3]!.next).toBeNull(); // the old head is now the tail
  });

  it('matches the array reference on 300 random lists (duplicates, negatives)', () => {
    const rnd = mulberry32(41);
    for (let t = 0; t < 300; t++) {
      const a = randomArray(rnd, 30, 1_000_000_000);
      expect(toArray(reverseList(fromArray(a)))).toEqual([...a].reverse());
    }
  });
});

describe('L2 · iterative, and reverse a sub-range in one pass', () => {
  it('reverses 300,000 nodes quickly without overflowing the stack', () => {
    const a = range(300_000);
    const head = fromArray(a);
    const start = performance.now();
    const result = reverseList(head);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(toArray(result)).toEqual(a.reverse());
  });

  it('reverseBetween reverses positions left..right', () => {
    expect(toArray(reverseBetween(fromArray([1, 2, 3, 4, 5]), 2, 4))).toEqual([1, 4, 3, 2, 5]);
    expect(toArray(reverseBetween(fromArray([1, 2, 3, 4, 5]), 1, 5))).toEqual([5, 4, 3, 2, 1]);
    expect(toArray(reverseBetween(fromArray([1, 2, 3, 4, 5]), 3, 3))).toEqual([1, 2, 3, 4, 5]);
    expect(toArray(reverseBetween(fromArray([1, 2, 3, 4, 5]), 4, 99))).toEqual([1, 2, 3, 5, 4]);
  });

  it('reverseBetween edge cases: empty list, left past the end, invalid ranges', () => {
    expect(reverseBetween(null, 1, 3)).toBeNull();
    expect(toArray(reverseBetween(fromArray([1, 2]), 5, 7))).toEqual([1, 2]);
    expect(() => reverseBetween(fromArray([1, 2, 3]), 0, 2)).toThrow(RangeError);
    expect(() => reverseBetween(fromArray([1, 2, 3]), 3, 2)).toThrow(RangeError);
    expect(() => reverseBetween(fromArray([1, 2, 3]), 1.5, 2)).toThrow(RangeError);
  });

  it('reverseBetween matches the reference on random cases and reuses nodes', () => {
    const rnd = mulberry32(4141);
    for (let t = 0; t < 400; t++) {
      const a = randomArray(rnd, 20, 50);
      const left = 1 + Math.floor(rnd() * (a.length + 2));
      const right = left + Math.floor(rnd() * 8);
      const head = fromArray(a);
      const before = new Set(nodesOf(head));
      const result = reverseBetween(head, left, right);
      expect(toArray(result)).toEqual(refBetween(a, left, right));
      for (const n of nodesOf(result)) expect(before.has(n)).toBe(true);
    }
  });

  it('reverseBetween on 300,000 nodes is linear', () => {
    const a = range(300_000);
    const start = performance.now();
    const result = reverseBetween(fromArray(a), 2, 299_999);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(toArray(result)).toEqual(refBetween(a, 2, 299_999));
  });
});

describe('L3 · palindrome check in O(1) extra space', () => {
  it('recognises odd and even palindromes and non-palindromes', () => {
    expect(isPalindrome(fromArray([1, 2, 2, 1]))).toBe(true);
    expect(isPalindrome(fromArray([1, 2, 3, 2, 1]))).toBe(true);
    expect(isPalindrome(fromArray([1, 2]))).toBe(false);
    expect(isPalindrome(fromArray([1, 2, 3, 1]))).toBe(false);
  });

  it('empty, single node and all-equal lists are palindromes', () => {
    expect(isPalindrome(null)).toBe(true);
    expect(isPalindrome(fromArray([5]))).toBe(true);
    expect(isPalindrome(fromArray([-4, -4, -4, -4, -4]))).toBe(true);
  });

  it('leaves the list exactly as it was (same nodes, same order)', () => {
    for (const a of [[1, 2, 3, 2, 1], [1, 2, 3, 4], [9, 9]]) {
      const head = fromArray(a);
      const before = nodesOf(head);
      isPalindrome(head);
      expect(nodesOf(head)).toEqual(before);
      expect(toArray(head)).toEqual(a);
    }
  });

  it('matches the reference on random lists, many of them palindromes', () => {
    const rnd = mulberry32(414141);
    for (let t = 0; t < 400; t++) {
      const half = randomArray(rnd, 10, 3);
      const middle = rnd() < 0.5 ? [Math.floor(rnd() * 3)] : [];
      let a = [...half, ...middle, ...[...half].reverse()];
      if (rnd() < 0.4 && a.length > 0) a[Math.floor(rnd() * a.length)]! += 1; // break it sometimes
      expect(isPalindrome(fromArray(a))).toBe(refPalindrome(a));
    }
  });

  it('handles a 300,001-node palindrome quickly', () => {
    const half = range(150_000);
    const a = [...half, 0, ...[...half].reverse()];
    const head = fromArray(a);
    const start = performance.now();
    expect(isPalindrome(head)).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(toArray(head)).toEqual(a);
  });
});
