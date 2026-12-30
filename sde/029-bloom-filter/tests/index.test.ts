import { describe, it, expect } from 'vitest';
import { BloomFilter, CountingBloomFilter, measureFalsePositiveRate } from '../src/index';

const items = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}-${i}`);

describe('L1 · add and mightContain', () => {
  it('an empty filter contains nothing', () => {
    const f = new BloomFilter({ bits: 1024, hashes: 3 });
    expect(f.mightContain('anything')).toBe(false);
    expect(f.mightContain('')).toBe(false);
    expect(f.count).toBe(0);
  });

  it('finds what was added', () => {
    const f = new BloomFilter({ bits: 1024, hashes: 3 });
    f.add('apple');
    f.add('banana');
    expect(f.mightContain('apple')).toBe(true);
    expect(f.mightContain('banana')).toBe(true);
    expect(f.mightContain('cherry')).toBe(false);
    expect(f.count).toBe(2);
  });

  it('never gives a false negative', () => {
    const f = new BloomFilter({ bits: 5000, hashes: 4 });
    const added = items('user', 1000);
    added.forEach((x) => f.add(x));
    expect(added.every((x) => f.mightContain(x))).toBe(true);
  });

  it('exposes its size and hash count', () => {
    const f = new BloomFilter({ bits: 100, hashes: 5 });
    expect(f.bitCount).toBe(100);
    expect(f.hashCount).toBe(5);
  });

  it('rejects invalid options', () => {
    expect(() => new BloomFilter({ bits: 0, hashes: 3 })).toThrow(RangeError);
    expect(() => new BloomFilter({ bits: 100, hashes: 0 })).toThrow(RangeError);
    expect(() => new BloomFilter({ bits: 10.5, hashes: 1 })).toThrow(RangeError);
  });
});

describe('L2 · sizing and measuring the false positive rate', () => {
  it('computes optimal m and k from n and p', () => {
    expect(BloomFilter.optimalParams(1000, 0.01)).toEqual({ bits: 9586, hashes: 7 });
    expect(BloomFilter.optimalParams(1_000_000, 0.001)).toEqual({ bits: 14_377_588, hashes: 10 });
  });

  it('rejects impossible targets', () => {
    expect(() => BloomFilter.optimalParams(0, 0.01)).toThrow(RangeError);
    expect(() => BloomFilter.optimalParams(100, 0)).toThrow(RangeError);
    expect(() => BloomFilter.optimalParams(100, 1)).toThrow(RangeError);
  });

  it('a filter sized for n items at 1% measures close to 1% false positives', () => {
    const f = BloomFilter.forCapacity(1000, 0.01);
    items('member', 1000).forEach((x) => f.add(x));
    const rate = measureFalsePositiveRate(f, items('stranger', 10_000));
    expect(rate).toBeGreaterThan(0);
    expect(rate).toBeLessThan(0.02);
    expect(measureFalsePositiveRate(f, [])).toBe(0);
  });

  it('predicts its false positive rate from the formula', () => {
    const f = BloomFilter.forCapacity(1000, 0.01);
    expect(f.expectedFalsePositiveRate()).toBe(0);
    items('member', 1000).forEach((x) => f.add(x));
    expect(f.expectedFalsePositiveRate()).toBeCloseTo(0.01, 3);
  });

  it('an optimally sized, full filter has about half its bits set', () => {
    const f = BloomFilter.forCapacity(2000, 0.01);
    expect(f.fillRatio()).toBe(0);
    items('member', 2000).forEach((x) => f.add(x));
    expect(f.fillRatio()).toBeGreaterThan(0.45);
    expect(f.fillRatio()).toBeLessThan(0.58);
  });

  it('overfilling makes the false positive rate much worse', () => {
    const f = BloomFilter.forCapacity(100, 0.01);
    items('member', 1000).forEach((x) => f.add(x));
    expect(measureFalsePositiveRate(f, items('stranger', 2000))).toBeGreaterThan(0.3);
  });
});

describe('L3 · counting filter and union', () => {
  it('a counting filter can remove items', () => {
    const f = new CountingBloomFilter({ bits: 1000, hashes: 4 });
    f.add('apple');
    f.add('banana');
    expect(f.remove('apple')).toBe(true);
    expect(f.mightContain('apple')).toBe(false);
    expect(f.mightContain('banana')).toBe(true);
  });

  it('remove of an absent item returns false and changes nothing', () => {
    const f = new CountingBloomFilter({ bits: 1000, hashes: 4 });
    f.add('apple');
    expect(f.remove('cherry')).toBe(false);
    expect(f.mightContain('apple')).toBe(true);
  });

  it('an item added twice needs two removes', () => {
    const f = new CountingBloomFilter({ bits: 1000, hashes: 4 });
    f.add('x');
    f.add('x');
    f.remove('x');
    expect(f.mightContain('x')).toBe(true);
    f.remove('x');
    expect(f.mightContain('x')).toBe(false);
  });

  it('counters saturate at 255 and then never go down', () => {
    const f = new CountingBloomFilter({ bits: 1000, hashes: 4 });
    for (let i = 0; i < 300; i++) f.add('hot');
    for (let i = 0; i < 300; i++) f.remove('hot');
    expect(f.mightContain('hot')).toBe(true); // safe: no false negative for anything sharing those slots
  });

  it('union contains everything from both filters without changing them', () => {
    const a = new BloomFilter({ bits: 2048, hashes: 3 });
    const b = new BloomFilter({ bits: 2048, hashes: 3 });
    items('a', 50).forEach((x) => a.add(x));
    items('b', 50).forEach((x) => b.add(x));
    const u = a.union(b);
    expect([...items('a', 50), ...items('b', 50)].every((x) => u.mightContain(x))).toBe(true);
    expect(u.count).toBe(100);
    expect(a.mightContain('b-0') && a.mightContain('b-1') && a.mightContain('b-2')).toBe(false);
  });

  it('union of differently sized filters throws', () => {
    const a = new BloomFilter({ bits: 1024, hashes: 3 });
    expect(() => a.union(new BloomFilter({ bits: 2048, hashes: 3 }))).toThrow(/incompatible/);
    expect(() => a.union(new BloomFilter({ bits: 1024, hashes: 4 }))).toThrow(/incompatible/);
  });
});
