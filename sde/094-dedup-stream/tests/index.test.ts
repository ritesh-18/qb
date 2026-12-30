import { describe, it, expect } from 'vitest';
import { ExactDeduper, dedupe, WindowDeduper, BloomFilter, RotatingBloomDeduper } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; }, set: (ms: number) => { t = ms; } };
}

describe('L1 · exact dedupe by id', () => {
  it('accepts an id the first time only', () => {
    const d = new ExactDeduper();
    expect(d.accept('a')).toBe(true);
    expect(d.accept('b')).toBe(true);
    expect(d.accept('a')).toBe(false);
    expect(d.size).toBe(2);
  });

  it('dedupe keeps the first occurrence, in input order', () => {
    const events = [
      { id: 'x', v: 1 },
      { id: 'y', v: 2 },
      { id: 'x', v: 3 },
      { id: 'z', v: 4 },
      { id: 'y', v: 5 },
    ];
    expect(dedupe(events, (e) => e.id)).toEqual([
      { id: 'x', v: 1 },
      { id: 'y', v: 2 },
      { id: 'z', v: 4 },
    ]);
  });

  it('handles empty input and works with any iterable', () => {
    expect(dedupe([], (s: string) => s)).toEqual([]);
    function* gen() {
      yield 'a';
      yield 'a';
      yield 'b';
    }
    expect(dedupe(gen(), (s) => s)).toEqual(['a', 'b']);
  });

  it('treats ids as case-sensitive exact strings', () => {
    const d = new ExactDeduper();
    expect(d.accept('Order-1')).toBe(true);
    expect(d.accept('order-1')).toBe(true);
    expect(d.accept('')).toBe(true);
    expect(d.accept('')).toBe(false);
  });
});

describe('L2 · time window with memory bound', () => {
  it('rejects duplicates inside the window and accepts again at windowMs', () => {
    const clock = fakeClock();
    const d = new WindowDeduper({ windowMs: 100, maxKeys: 10, now: clock.now });
    expect(d.accept('a')).toBe(true);
    clock.advance(99);
    expect(d.accept('a')).toBe(false);
    clock.advance(1);
    expect(d.accept('a')).toBe(true);
  });

  it('duplicates do not extend the window', () => {
    const clock = fakeClock();
    const d = new WindowDeduper({ windowMs: 100, maxKeys: 10, now: clock.now });
    d.accept('a'); // t=0
    clock.set(60);
    expect(d.accept('a')).toBe(false);
    clock.set(100);
    expect(d.accept('a')).toBe(true); // window still measured from t=0
  });

  it('expired keys stop counting towards size', () => {
    const clock = fakeClock();
    const d = new WindowDeduper({ windowMs: 100, maxKeys: 10, now: clock.now });
    d.accept('a');
    clock.advance(50);
    d.accept('b');
    expect(d.size).toBe(2);
    clock.advance(50);
    expect(d.size).toBe(1);
    clock.advance(50);
    expect(d.size).toBe(0);
  });

  it('never holds more than maxKeys, dropping the oldest and counting it', () => {
    const clock = fakeClock();
    const d = new WindowDeduper({ windowMs: 1_000, maxKeys: 3, now: clock.now });
    for (const id of ['a', 'b', 'c', 'd']) {
      d.accept(id);
      clock.advance(1);
    }
    expect(d.size).toBe(3);
    expect(d.forcedEvictions).toBe(1);
    expect(d.accept('a')).toBe(true); // 'a' was forgotten early: the price of the bound
    expect(d.accept('d')).toBe(false);
  });

  it('expiry does not count as a forced eviction', () => {
    const clock = fakeClock();
    const d = new WindowDeduper({ windowMs: 10, maxKeys: 2, now: clock.now });
    d.accept('a');
    d.accept('b');
    clock.advance(10);
    d.accept('c');
    d.accept('d');
    expect(d.forcedEvictions).toBe(0);
    expect(d.size).toBe(2);
  });

  it('rejects invalid options', () => {
    const clock = fakeClock();
    expect(() => new WindowDeduper({ windowMs: 0, maxKeys: 1, now: clock.now })).toThrow(RangeError);
    expect(() => new WindowDeduper({ windowMs: 10, maxKeys: 0, now: clock.now })).toThrow(RangeError);
  });

  it('100k events with a sliding window finish quickly', () => {
    const clock = fakeClock();
    const d = new WindowDeduper({ windowMs: 1_000, maxKeys: 5_000, now: clock.now });
    const start = performance.now();
    let accepted = 0;
    for (let i = 0; i < 100_000; i++) {
      clock.advance(1);
      if (d.accept(`e${i % 2_000}`)) accepted++;
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(accepted).toBe(2_000 * 50); // each id repeats every 2000 ms, window is 1000 ms
  });
});

describe('L3 · Bloom filters and rotating windows', () => {
  it('a Bloom filter never gives a false negative', () => {
    const f = new BloomFilter(4096, 4);
    for (let i = 0; i < 300; i++) f.add(`k${i}`);
    for (let i = 0; i < 300; i++) expect(f.has(`k${i}`)).toBe(true);
  });

  it('optimal() sizes the filter from n and p, and the measured false positive rate is close', () => {
    const { bits, hashes } = BloomFilter.optimal(1000, 0.01);
    expect(bits).toBe(9586);
    expect(hashes).toBe(7);
    const f = new BloomFilter(bits, hashes);
    for (let i = 0; i < 1000; i++) f.add(`in-${i}`);
    let fp = 0;
    for (let i = 0; i < 10_000; i++) if (f.has(`out-${i}`)) fp++;
    expect(fp / 10_000).toBeLessThan(0.025);
  });

  it('rejects invalid sizes', () => {
    expect(() => new BloomFilter(0, 3)).toThrow(RangeError);
    expect(() => new BloomFilter(100, 0)).toThrow(RangeError);
    expect(() => BloomFilter.optimal(100, 1)).toThrow(RangeError);
    expect(() => BloomFilter.optimal(0, 0.01)).toThrow(RangeError);
  });

  it('rotating deduper rejects a duplicate for at least windowMs, even across a rotation', () => {
    const clock = fakeClock();
    const d = new RotatingBloomDeduper({ windowMs: 100, expectedPerWindow: 100, falsePositiveRate: 0.01, now: clock.now });
    clock.set(90);
    expect(d.accept('a')).toBe(true);
    clock.set(150); // next window: 'a' now lives in the previous filter
    expect(d.accept('a')).toBe(false);
    clock.set(189);
    expect(d.accept('a')).toBe(false);
  });

  it('forgets an id after two windows', () => {
    const clock = fakeClock();
    const d = new RotatingBloomDeduper({ windowMs: 100, expectedPerWindow: 100, falsePositiveRate: 0.01, now: clock.now });
    d.accept('a'); // t=0, window 0
    clock.set(200); // window 2
    expect(d.accept('a')).toBe(true);
  });

  it('a long gap clears both filters', () => {
    const clock = fakeClock();
    const d = new RotatingBloomDeduper({ windowMs: 100, expectedPerWindow: 100, falsePositiveRate: 0.01, now: clock.now });
    d.accept('a');
    d.accept('b');
    clock.set(10_000);
    expect(d.accept('a')).toBe(true);
    expect(d.accept('b')).toBe(true);
  });

  it('memory stays fixed while traffic grows', () => {
    const clock = fakeClock();
    const d = new RotatingBloomDeduper({ windowMs: 100, expectedPerWindow: 1000, falsePositiveRate: 0.01, now: clock.now });
    const before = d.memoryBits();
    expect(before).toBe(2 * 9586);
    for (let i = 0; i < 5_000; i++) {
      if (i % 1000 === 0) clock.advance(100);
      d.accept(`id-${i}`);
    }
    expect(d.memoryBits()).toBe(before);
  });
});
