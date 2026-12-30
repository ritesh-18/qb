import { describe, it, expect, vi } from 'vitest';
import { LRUCache } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

describe('L1 · basic LRU', () => {
  it('returns stored values and undefined for missing keys', () => {
    const c = new LRUCache<string, number>({ capacity: 2 });
    c.put('a', 1);
    expect(c.get('a')).toBe(1);
    expect(c.get('zzz')).toBeUndefined();
  });

  it('evicts the least recently used key', () => {
    const c = new LRUCache<string, number>({ capacity: 2 });
    c.put('a', 1);
    c.put('b', 2);
    c.get('a'); // a is now most recent
    c.put('c', 3);
    expect(c.get('b')).toBeUndefined();
    expect(c.get('a')).toBe(1);
    expect(c.get('c')).toBe(3);
    expect(c.size).toBe(2);
  });

  it('updating a key refreshes its recency and does not grow size', () => {
    const c = new LRUCache<string, number>({ capacity: 2 });
    c.put('a', 1);
    c.put('b', 2);
    c.put('a', 10);
    c.put('c', 3); // evicts b, not a
    expect(c.get('a')).toBe(10);
    expect(c.get('b')).toBeUndefined();
    expect(c.size).toBe(2);
  });

  it('works with capacity 1', () => {
    const c = new LRUCache<number, string>({ capacity: 1 });
    c.put(1, 'x');
    c.put(2, 'y');
    expect(c.get(1)).toBeUndefined();
    expect(c.get(2)).toBe('y');
  });

  it('rejects invalid capacity', () => {
    expect(() => new LRUCache({ capacity: 0 })).toThrow(RangeError);
    expect(() => new LRUCache({ capacity: -3 })).toThrow(RangeError);
  });

  it('is O(1): 200k operations finish quickly', () => {
    const c = new LRUCache<number, number>({ capacity: 1000 });
    const start = performance.now();
    for (let i = 0; i < 200_000; i++) {
      c.put(i, i);
      c.get(i - 500);
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(c.size).toBe(1000);
  });
});

describe('L2 · TTL', () => {
  it('expires entries after the default ttl', () => {
    const clock = fakeClock();
    const c = new LRUCache<string, number>({ capacity: 5, ttlMs: 100, now: clock.now });
    c.put('a', 1);
    clock.advance(99);
    expect(c.get('a')).toBe(1);
    clock.advance(1);
    expect(c.get('a')).toBeUndefined();
    expect(c.has('a')).toBe(false);
  });

  it('per-entry ttl overrides the default', () => {
    const clock = fakeClock();
    const c = new LRUCache<string, number>({ capacity: 5, ttlMs: 100, now: clock.now });
    c.put('short', 1, { ttlMs: 10 });
    c.put('long', 2, { ttlMs: 1000 });
    clock.advance(500);
    expect(c.get('short')).toBeUndefined();
    expect(c.get('long')).toBe(2);
  });

  it('expired entries do not count towards size', () => {
    const clock = fakeClock();
    const c = new LRUCache<string, number>({ capacity: 5, now: clock.now });
    c.put('a', 1, { ttlMs: 10 });
    c.put('b', 2);
    clock.advance(10);
    expect(c.size).toBe(1);
  });

  it('has() does not change recency', () => {
    const c = new LRUCache<string, number>({ capacity: 2 });
    c.put('a', 1);
    c.put('b', 2);
    c.has('a');
    c.put('c', 3); // a is still the LRU entry
    expect(c.has('a')).toBe(false);
    expect(c.has('b')).toBe(true);
  });

  it('delete removes an entry and reports whether it existed', () => {
    const c = new LRUCache<string, number>({ capacity: 2 });
    c.put('a', 1);
    expect(c.delete('a')).toBe(true);
    expect(c.delete('a')).toBe(false);
    expect(c.size).toBe(0);
  });

  it('re-putting an expired key works like a fresh insert', () => {
    const clock = fakeClock();
    const c = new LRUCache<string, number>({ capacity: 2, ttlMs: 5, now: clock.now });
    c.put('a', 1);
    clock.advance(10);
    c.put('a', 2);
    expect(c.get('a')).toBe(2);
  });
});

describe('L3 · eviction callback, stats, peek, keys', () => {
  it('calls onEvict with the right reason', () => {
    const clock = fakeClock();
    const onEvict = vi.fn();
    const c = new LRUCache<string, number>({ capacity: 2, now: clock.now, onEvict });
    c.put('a', 1);
    c.put('b', 2, { ttlMs: 5 });
    c.put('a', 11); // overwrite: not an eviction
    expect(onEvict).not.toHaveBeenCalled();
    c.delete('a');
    expect(onEvict).toHaveBeenLastCalledWith('a', 11, 'deleted');
    clock.advance(5);
    c.get('b');
    expect(onEvict).toHaveBeenLastCalledWith('b', 2, 'expired');
    c.put('x', 1);
    c.put('y', 2);
    c.put('z', 3);
    expect(onEvict).toHaveBeenLastCalledWith('x', 1, 'capacity');
  });

  it('prefers evicting expired entries over live ones when full', () => {
    const clock = fakeClock();
    const onEvict = vi.fn();
    const c = new LRUCache<string, number>({ capacity: 2, now: clock.now, onEvict });
    c.put('live', 1);
    c.put('dying', 2, { ttlMs: 5 });
    c.get('live'); // 'dying' would be LRU anyway; make 'live' the LRU instead:
    c.get('dying');
    clock.advance(5);
    c.put('new', 3);
    expect(c.get('live')).toBe(1);
    expect(onEvict).toHaveBeenCalledWith('dying', 2, 'expired');
    expect(onEvict).not.toHaveBeenCalledWith('live', 1, 'capacity');
  });

  it('tracks hits, misses and evictions', () => {
    const c = new LRUCache<string, number>({ capacity: 1 });
    c.put('a', 1);
    c.get('a');
    c.get('b');
    c.put('b', 2);
    c.peek('b'); // peek does not count
    expect(c.stats()).toEqual({ hits: 1, misses: 1, evictions: 1 });
  });

  it('peek does not change recency', () => {
    const c = new LRUCache<string, number>({ capacity: 2 });
    c.put('a', 1);
    c.put('b', 2);
    expect(c.peek('a')).toBe(1);
    c.put('c', 3);
    expect(c.peek('a')).toBeUndefined();
  });

  it('keys() lists live keys from most to least recent', () => {
    const clock = fakeClock();
    const c = new LRUCache<string, number>({ capacity: 3, now: clock.now });
    c.put('a', 1);
    c.put('b', 2, { ttlMs: 1 });
    c.put('c', 3);
    c.get('a');
    clock.advance(1);
    expect(c.keys()).toEqual(['a', 'c']);
  });
});
