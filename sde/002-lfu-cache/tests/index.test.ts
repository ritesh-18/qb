import { describe, it, expect } from 'vitest';
import { LFUCache } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

describe('L1 · basic LFU', () => {
  it('returns stored values and undefined for missing keys', () => {
    const c = new LFUCache<string, number>({ capacity: 2 });
    c.put('a', 1);
    expect(c.get('a')).toBe(1);
    expect(c.get('nope')).toBeUndefined();
  });

  it('evicts the least frequently used key', () => {
    const c = new LFUCache<string, number>({ capacity: 2 });
    c.put('a', 1);
    c.put('b', 2);
    c.get('a'); // a=2, b=1
    c.put('c', 3); // evicts b
    expect(c.get('b')).toBeUndefined();
    expect(c.get('a')).toBe(1);
    expect(c.get('c')).toBe(3);
  });

  it('breaks frequency ties by evicting the least recently used', () => {
    const c = new LFUCache<string, number>({ capacity: 2 });
    c.put('a', 1);
    c.put('b', 2);
    c.get('a');
    c.get('b'); // both freq 2, a used less recently
    c.put('c', 3);
    expect(c.has('a')).toBe(false);
    expect(c.has('b')).toBe(true);
  });

  it('a new key is never evicted by its own insertion', () => {
    const c = new LFUCache<string, number>({ capacity: 2 });
    c.put('a', 1);
    c.get('a');
    c.get('a');
    c.put('b', 2);
    c.get('b');
    c.put('c', 3); // b (freq 2) goes, c stays even though it has freq 1
    expect(c.get('c')).toBe(3);
    expect(c.get('b')).toBeUndefined();
    expect(c.size).toBe(2);
  });

  it('updating a key keeps the size and counts as a use', () => {
    const c = new LFUCache<string, number>({ capacity: 2 });
    c.put('a', 1);
    c.put('b', 2);
    c.put('a', 10); // a=2
    c.put('c', 3); // evicts b
    expect(c.get('a')).toBe(10);
    expect(c.get('b')).toBeUndefined();
    expect(c.size).toBe(2);
  });

  it('rejects invalid capacity', () => {
    expect(() => new LFUCache({ capacity: 0 })).toThrow(RangeError);
    expect(() => new LFUCache({ capacity: 1.5 })).toThrow(RangeError);
  });

  it('is O(1): 100k rounds finish quickly', () => {
    const c = new LFUCache<number, number>({ capacity: 1000 });
    const start = performance.now();
    for (let i = 0; i < 100_000; i++) {
      c.put(i, i);
      c.get(i - 1);
      c.get(i % 50); // a few very hot keys
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(c.size).toBe(1000);
  });
});

describe('L2 · TTL with an injected clock', () => {
  it('expires entries after the default ttl', () => {
    const clock = fakeClock();
    const c = new LFUCache<string, number>({ capacity: 3, ttlMs: 100, now: clock.now });
    c.put('a', 1);
    clock.advance(99);
    expect(c.get('a')).toBe(1);
    clock.advance(1);
    expect(c.get('a')).toBeUndefined();
    expect(c.has('a')).toBe(false);
  });

  it('per-entry ttl overrides the default and expired entries do not count in size', () => {
    const clock = fakeClock();
    const c = new LFUCache<string, number>({ capacity: 3, ttlMs: 1000, now: clock.now });
    c.put('short', 1, { ttlMs: 10 });
    c.put('long', 2);
    clock.advance(10);
    expect(c.size).toBe(1);
    expect(c.get('long')).toBe(2);
  });

  it('drops an expired entry before evicting a live one, even a rarely used live one', () => {
    const clock = fakeClock();
    const c = new LFUCache<string, number>({ capacity: 2, now: clock.now });
    c.put('hot', 1, { ttlMs: 5 });
    for (let i = 0; i < 5; i++) c.get('hot');
    c.put('cold', 2);
    clock.advance(5);
    c.put('new', 3);
    expect(c.get('cold')).toBe(2);
    expect(c.get('new')).toBe(3);
    expect(c.stats().evictions).toBe(0);
  });

  it('re-putting an expired key starts again at frequency 1', () => {
    const clock = fakeClock();
    const c = new LFUCache<string, number>({ capacity: 2, ttlMs: 5, now: clock.now });
    c.put('a', 1);
    c.get('a');
    c.get('a');
    clock.advance(5);
    c.put('a', 2);
    expect(c.frequency('a')).toBe(1);
  });

  it('delete removes an entry, and the cache still evicts correctly afterwards', () => {
    const c = new LFUCache<string, number>({ capacity: 2 });
    c.put('a', 1);
    c.put('b', 2);
    c.get('b');
    c.get('b');
    expect(c.delete('a')).toBe(true); // minFreq bucket is now empty
    expect(c.delete('a')).toBe(false);
    c.put('c', 3);
    c.get('c');
    c.get('c');
    c.get('c'); // c=4, b=3
    c.put('d', 4); // must evict b, the real minimum
    expect(c.has('b')).toBe(false);
    expect(c.has('c')).toBe(true);
  });

  it('has() does not change frequency', () => {
    const c = new LFUCache<string, number>({ capacity: 2 });
    c.put('a', 1);
    c.has('a');
    c.has('a');
    expect(c.frequency('a')).toBe(1);
  });
});

describe('L3 · frequency decay and stats', () => {
  it('halves every count after each decayEvery operations', () => {
    const c = new LFUCache<string, number>({ capacity: 5, decayEvery: 4 });
    c.put('a', 1); // op 1, a=1
    c.get('a'); // op 2, a=2
    c.get('a'); // op 3, a=3
    c.put('b', 2); // op 4 -> decay: a=1, b=max(1, 0)=1
    expect(c.frequency('a')).toBe(1);
    expect(c.frequency('b')).toBe(1);
    expect(c.stats().decays).toBe(1);
  });

  it('lets a key that was hot long ago be evicted', () => {
    const run = (decayEvery?: number) => {
      const c = new LFUCache<string, number>({ capacity: 2, decayEvery });
      c.put('old', 1);
      for (let i = 0; i < 5; i++) c.get('old'); // old=6 (decay at op 6 -> 3)
      c.put('new', 2);
      for (let i = 0; i < 4; i++) c.get('new'); // new=5
      c.put('x', 3); // without decay: new(5) < old(6) is evicted. With decay: old(3) is evicted
      return c;
    };
    expect(run().has('old')).toBe(true);
    expect(run().has('new')).toBe(false);
    expect(run(6).has('old')).toBe(false);
    expect(run(6).has('new')).toBe(true);
  });

  it('after decay, ties are still broken by recency', () => {
    const c = new LFUCache<string, number>({ capacity: 2, decayEvery: 6 });
    c.put('a', 1); // 1
    c.put('b', 2); // 2
    c.get('b'); // 3 b=2
    c.get('a'); // 4 a=2
    c.get('a'); // 5 a=3
    c.get('b'); // 6 b=3 -> decay: a=1, b=1, and b is more recent
    c.put('c', 3);
    expect(c.has('a')).toBe(false);
    expect(c.has('b')).toBe(true);
  });

  it('tracks hits, misses and capacity evictions', () => {
    const c = new LFUCache<string, number>({ capacity: 1 });
    c.put('a', 1);
    c.get('a');
    c.get('zz');
    c.put('b', 2);
    c.has('b'); // not a hit
    expect(c.stats()).toEqual({ hits: 1, misses: 1, evictions: 1, decays: 0 });
  });

  it('frequency() is undefined for missing keys and rejects bad decayEvery', () => {
    const c = new LFUCache<string, number>({ capacity: 1 });
    expect(c.frequency('none')).toBeUndefined();
    expect(() => new LFUCache({ capacity: 1, decayEvery: 0 })).toThrow(RangeError);
  });
});
