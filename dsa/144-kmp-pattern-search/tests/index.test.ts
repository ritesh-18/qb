import { describe, it, expect } from 'vitest';
import { findAll, prefixFunction, StreamMatcher } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomString(rand: () => number, alphabet: string, len: number): string {
  let s = '';
  for (let i = 0; i < len; i++) s += alphabet[Math.floor(rand() * alphabet.length)];
  return s;
}

// Brute-force references.
function bruteFindAll(text: string, pattern: string): number[] {
  const out: number[] = [];
  if (!pattern) return out;
  for (let i = 0; i + pattern.length <= text.length; i++) if (text.slice(i, i + pattern.length) === pattern) out.push(i);
  return out;
}

function brutePrefixFunction(s: string): number[] {
  return [...s].map((_, i) => {
    const sub = s.slice(0, i + 1);
    for (let len = i; len > 0; len--) if (sub.slice(0, len) === sub.slice(sub.length - len)) return len;
    return 0;
  });
}

describe('L1 · find every occurrence', () => {
  it('finds all start indexes', () => {
    expect(findAll('abxabcabcaby', 'abcaby')).toEqual([6]);
    expect(findAll('hello world, hello', 'hello')).toEqual([0, 13]);
  });

  it('includes overlapping matches', () => {
    expect(findAll('aaaa', 'aa')).toEqual([0, 1, 2]);
    expect(findAll('abababa', 'aba')).toEqual([0, 2, 4]);
  });

  it('returns [] when there is no match, the pattern is longer, or the pattern is empty', () => {
    expect(findAll('abc', 'abd')).toEqual([]);
    expect(findAll('ab', 'abc')).toEqual([]);
    expect(findAll('abc', '')).toEqual([]);
    expect(findAll('', 'a')).toEqual([]);
  });

  it('matches the whole text and single characters', () => {
    expect(findAll('abc', 'abc')).toEqual([0]);
    expect(findAll('banana', 'a')).toEqual([1, 3, 5]);
    expect(findAll('x', 'x')).toEqual([0]);
  });

  it('agrees with brute force on random strings over a small alphabet', () => {
    const rand = mulberry32(144);
    for (let trial = 0; trial < 300; trial++) {
      const text = randomString(rand, 'ab', Math.floor(rand() * 40));
      const pattern = randomString(rand, 'ab', 1 + Math.floor(rand() * 5));
      expect(findAll(text, pattern)).toEqual(bruteFindAll(text, pattern));
    }
  });
});

describe('L2 · linear time with the prefix function', () => {
  it('prefixFunction on known examples', () => {
    expect(prefixFunction('abcabcd')).toEqual([0, 0, 0, 1, 2, 3, 0]);
    expect(prefixFunction('aabaaab')).toEqual([0, 1, 0, 1, 2, 2, 3]);
    expect(prefixFunction('aaaa')).toEqual([0, 1, 2, 3]);
    expect(prefixFunction('')).toEqual([]);
  });

  it('prefixFunction agrees with brute force on random strings', () => {
    const rand = mulberry32(9);
    for (let trial = 0; trial < 200; trial++) {
      const s = randomString(rand, 'abc'.slice(0, 1 + (trial % 3)), Math.floor(rand() * 25));
      expect(prefixFunction(s)).toEqual(brutePrefixFunction(s));
    }
  });

  it('worst case for naive search: 200k a-s with a 100k a-s pattern', () => {
    const text = 'a'.repeat(200_000);
    const pattern = 'a'.repeat(100_000);
    const start = performance.now();
    const res = findAll(text, pattern);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(res.length).toBe(100_001);
    expect(res[0]).toBe(0);
    expect(res[100_000]).toBe(100_000);
  });

  it('near-miss pattern on a long periodic text is fast and finds nothing', () => {
    const text = 'ab'.repeat(150_000);
    const pattern = 'ab'.repeat(50_000) + 'b';
    const start = performance.now();
    expect(findAll(text, pattern)).toEqual([]);
    expect(findAll(text + 'b', pattern)).toEqual([200_000]);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · matching a stream, one character at a time', () => {
  it('reports true exactly when the stream ends with the pattern', () => {
    const m = new StreamMatcher('aba');
    const results = [...'xababa'].map((c) => m.push(c));
    expect(results).toEqual([false, false, false, true, false, true]);
    expect(m.count).toBe(2);
  });

  it('agrees with findAll on a random stream', () => {
    const rand = mulberry32(21);
    const text = randomString(rand, 'ab', 2000);
    const pattern = 'abaab';
    const m = new StreamMatcher(pattern);
    const hits: number[] = [];
    for (let i = 0; i < text.length; i++) if (m.push(text[i]!)) hits.push(i - pattern.length + 1);
    expect(hits).toEqual(bruteFindAll(text, pattern));
    expect(m.count).toBe(hits.length);
  });

  it('reset clears progress and the count', () => {
    const m = new StreamMatcher('ab');
    m.push('a');
    m.push('b');
    m.push('a');
    m.reset();
    expect(m.count).toBe(0);
    expect(m.push('b')).toBe(false); // the earlier 'a' was forgotten
    expect(m.push('a')).toBe(false);
    expect(m.push('b')).toBe(true);
  });

  it('rejects an empty pattern and multi-character pushes', () => {
    expect(() => new StreamMatcher('')).toThrow(RangeError);
    const m = new StreamMatcher('a');
    expect(() => m.push('ab')).toThrow(RangeError);
    expect(() => m.push('')).toThrow(RangeError);
    expect(m.push('a')).toBe(true);
    expect(m.push('a')).toBe(true);
  });

  it('handles a million-character stream in constant memory per step', () => {
    const m = new StreamMatcher('aab');
    const start = performance.now();
    for (let i = 0; i < 1_000_000; i++) m.push(i % 3 === 2 ? 'b' : 'a');
    expect(performance.now() - start).toBeLessThan(1500);
    expect(m.count).toBe(333_333);
  });
});
