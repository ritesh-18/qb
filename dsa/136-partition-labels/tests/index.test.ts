import { describe, it, expect } from 'vitest';
import { partitionLabels, partitionLabelsStream } from '../src/index';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomString(rand: () => number, n: number, alphabet: string): string {
  let s = '';
  for (let i = 0; i < n; i++) s += alphabet[Math.floor(rand() * alphabet.length)]!;
  return s;
}

// Brute force: a cut after position i is allowed if no character appears on both sides. O(n²).
function brutePartition(s: string): number[] {
  const sizes: number[] = [];
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const left = new Set(s.slice(start, i + 1));
    let ok = true;
    for (let j = i + 1; j < s.length && ok; j++) if (left.has(s[j]!)) ok = false;
    if (ok) {
      sizes.push(i - start + 1);
      start = i + 1;
    }
  }
  return sizes;
}

// An iterable that refuses to be read twice.
function readOnce(s: string): Iterable<string> {
  let used = false;
  return {
    [Symbol.iterator]() {
      if (used) throw new Error('the stream was read twice');
      used = true;
      return s[Symbol.iterator]();
    },
  };
}

// 150,000 characters in blocks of three: each block uses its own character.
function blockString(blocks: number): string {
  const parts: string[] = [];
  for (let b = 0; b < blocks; b++) {
    const c = String.fromCharCode(0x4e00 + (b % 20_000));
    parts.push(c + c + c);
  }
  return parts.join('');
}

describe('L1 · split the string', () => {
  it('solves the classic examples', () => {
    expect(partitionLabels('ababcbacadefegdehijhklij')).toEqual([9, 7, 8]);
    expect(partitionLabels('eccbbbbdec')).toEqual([10]);
  });

  it('gives one piece per character when nothing repeats', () => {
    expect(partitionLabels('abc')).toEqual([1, 1, 1]);
  });

  it('handles empty, single-character and all-equal strings', () => {
    expect(partitionLabels('')).toEqual([]);
    expect(partitionLabels('z')).toEqual([1]);
    expect(partitionLabels('aaaa')).toEqual([4]);
  });

  it('handles characters outside a to z', () => {
    expect(partitionLabels('A1a1Bb')).toEqual([1, 3, 1, 1]);
    expect(partitionLabels('€ä€ ö')).toEqual([3, 1, 1]);
  });

  it('matches brute force on 400 random strings', () => {
    const rand = mulberry32(136);
    for (let t = 0; t < 400; t++) {
      const s = randomString(rand, Math.floor(rand() * 30), 'abcdefgh');
      expect(partitionLabels(s)).toEqual(brutePartition(s));
    }
  });
});

describe('L2 · linear time, any characters', () => {
  it('splits 150,000 characters with 20,000 distinct ones quickly', () => {
    const s = blockString(50_000);
    const start = performance.now();
    const sizes = partitionLabels(s);
    expect(performance.now() - start).toBeLessThan(1500);
    // Blocks b and b + 20,000 share a character, so everything between them merges.
    expect(sizes.length).toBe(1);
    expect(sizes[0]).toBe(150_000);
  });

  it('produces 100,000 pieces quickly when no block repeats', () => {
    const parts: string[] = [];
    for (let b = 0; b < 50_000; b++) {
      const c = String.fromCharCode(0x100 + b); // 50,000 distinct characters, all below the surrogate range
      parts.push(c + c);
    }
    const s = parts.join('') + 'xyz';
    const start = performance.now();
    const sizes = partitionLabels(s);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(sizes.length).toBe(50_003);
    expect(sizes.slice(0, 3)).toEqual([2, 2, 2]);
    expect(sizes.slice(-3)).toEqual([1, 1, 1]);
  });

  it('handles 300,000 random lowercase characters quickly', () => {
    const rand = mulberry32(2136);
    const s = randomString(rand, 300_000, 'abcdefghijklmnopqrstuvwxyz') + 'QRS';
    const start = performance.now();
    const sizes = partitionLabels(s);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(sizes).toEqual([300_000, 1, 1, 1]);
  });

  it('matches brute force on random strings with a large alphabet', () => {
    const rand = mulberry32(2137);
    const alphabet = Array.from({ length: 40 }, (_, i) => String.fromCharCode(0x3b1 + i)).join('');
    for (let t = 0; t < 200; t++) {
      const s = randomString(rand, Math.floor(rand() * 60), alphabet);
      expect(partitionLabels(s)).toEqual(brutePartition(s));
    }
  });
});

describe('L3 · one pass over a stream', () => {
  it('works on a generator', () => {
    function* gen() {
      yield* 'abac';
    }
    expect(partitionLabelsStream(gen())).toEqual([3, 1]);
  });

  it('reads the input only once and matches the classic example', () => {
    expect(partitionLabelsStream(readOnce('ababcbacadefegdehijhklij'))).toEqual([9, 7, 8]);
    expect(partitionLabelsStream(readOnce(''))).toEqual([]);
  });

  it('merges several earlier pieces when an old character returns', () => {
    // a | b | c | d look separate until the final 'a' joins them all.
    expect(partitionLabelsStream(readOnce('abcdae'))).toEqual([5, 1]);
    expect(partitionLabelsStream(readOnce('abcbdca'))).toEqual([7]);
  });

  it('throws a RangeError for items that are not single characters', () => {
    expect(() => partitionLabelsStream(['a', 'bc'])).toThrow(RangeError);
    expect(() => partitionLabelsStream(['a', ''])).toThrow(RangeError);
  });

  it('matches brute force on 400 random streams', () => {
    const rand = mulberry32(3136);
    for (let t = 0; t < 400; t++) {
      const s = randomString(rand, Math.floor(rand() * 30), 'abcdefgh');
      expect(partitionLabelsStream(readOnce(s))).toEqual(brutePartition(s));
    }
  });

  it('streams 150,000 characters quickly', () => {
    const s = blockString(50_000);
    const start = performance.now();
    expect(partitionLabelsStream(readOnce(s))).toEqual([150_000]);
    const wraps = Array.from({ length: 100_000 }, (_, i) => String.fromCharCode(0x100 + (i % 50_000)));
    // Characters repeat after 50,000, so the whole thing is one piece: a big merge at the halfway point.
    expect(partitionLabelsStream(wraps)).toEqual([100_000]);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
