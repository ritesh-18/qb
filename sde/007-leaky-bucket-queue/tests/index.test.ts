import { describe, it, expect } from 'vitest';
import { LeakyBucket } from '../src/index';

describe('L1 · queue and release at a fixed rate', () => {
  it('releases at most leakPerTick items per tick, in FIFO order', () => {
    const b = new LeakyBucket<string>({ leakPerTick: 2 });
    for (const r of ['r1', 'r2', 'r3', 'r4', 'r5']) b.submit(r);
    expect(b.tick()).toEqual(['r1', 'r2']);
    expect(b.tick()).toEqual(['r3', 'r4']);
    expect(b.tick()).toEqual(['r5']);
    expect(b.tick()).toEqual([]);
  });

  it('smooths a burst into a steady output', () => {
    const b = new LeakyBucket<number>({ leakPerTick: 3 });
    for (let i = 0; i < 10; i++) b.submit(i);
    const perTick = [b.tick().length, b.tick().length, b.tick().length, b.tick().length];
    expect(perTick).toEqual([3, 3, 3, 1]);
  });

  it('tracks size and accepts items between ticks', () => {
    const b = new LeakyBucket<string>({ leakPerTick: 1 });
    expect(b.submit('a')).toBe(true);
    b.submit('b');
    expect(b.size).toBe(2);
    expect(b.tick()).toEqual(['a']);
    b.submit('c');
    expect(b.tick()).toEqual(['b']);
    expect(b.tick()).toEqual(['c']);
    expect(b.size).toBe(0);
  });

  it('rejects an invalid leak rate', () => {
    expect(() => new LeakyBucket({ leakPerTick: 0 })).toThrow(RangeError);
    expect(() => new LeakyBucket({ leakPerTick: 1.5 })).toThrow(RangeError);
  });

  it('handles 100k items quickly (no O(n) shift)', () => {
    const b = new LeakyBucket<number>({ leakPerTick: 100 });
    const start = performance.now();
    for (let i = 0; i < 100_000; i++) b.submit(i);
    let total = 0;
    while (b.size > 0) total += b.tick().length;
    expect(total).toBe(100_000);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L2 · bounded queue', () => {
  it('rejects new items when the queue is full', () => {
    const b = new LeakyBucket<string>({ leakPerTick: 1, maxQueue: 2 });
    expect(b.submit('a')).toBe(true);
    expect(b.submit('b')).toBe(true);
    expect(b.submit('c')).toBe(false);
    expect(b.size).toBe(2);
  });

  it('accepts again once a tick frees space', () => {
    const b = new LeakyBucket<string>({ leakPerTick: 1, maxQueue: 2 });
    b.submit('a');
    b.submit('b');
    b.submit('x');
    b.tick();
    expect(b.submit('c')).toBe(true);
    expect([...b.tick(), ...b.tick()]).toEqual(['b', 'c']);
  });

  it('counts accepted, rejected and released items', () => {
    const b = new LeakyBucket<number>({ leakPerTick: 2, maxQueue: 3 });
    for (let i = 0; i < 5; i++) b.submit(i);
    b.tick();
    expect(b.stats()).toEqual({ accepted: 3, rejected: 2, released: 2 });
  });

  it('rejects an invalid maxQueue', () => {
    expect(() => new LeakyBucket({ leakPerTick: 1, maxQueue: 0 })).toThrow(RangeError);
  });
});

describe('L3 · priorities and per-client fairness', () => {
  it('releases higher priorities first, FIFO within a priority', () => {
    const b = new LeakyBucket<string>({ leakPerTick: 10 });
    b.submit('low1', { priority: 0 });
    b.submit('high1', { priority: 5 });
    b.submit('low2', { priority: 0 });
    b.submit('high2', { priority: 5 });
    b.submit('mid', { priority: 1 });
    expect(b.tick()).toEqual(['high1', 'high2', 'mid', 'low1', 'low2']);
  });

  it('round-robins between clients so one noisy client cannot starve others', () => {
    const b = new LeakyBucket<string>({ leakPerTick: 2 });
    for (let i = 1; i <= 4; i++) b.submit(`noisy${i}`, { client: 'noisy' });
    b.submit('quiet1', { client: 'quiet' });
    b.submit('quiet2', { client: 'quiet' });
    expect(b.tick()).toEqual(['noisy1', 'quiet1']);
    expect(b.tick()).toEqual(['noisy2', 'quiet2']);
    expect(b.tick()).toEqual(['noisy3', 'noisy4']);
  });

  it('a client that runs out leaves the rotation and rejoins at the back', () => {
    const b = new LeakyBucket<string>({ leakPerTick: 1 });
    b.submit('a1', { client: 'a' });
    b.submit('b1', { client: 'b' });
    b.submit('b2', { client: 'b' });
    expect(b.tick()).toEqual(['a1']); // a is now empty and leaves
    b.submit('a2', { client: 'a' }); // a rejoins behind b
    expect(b.tick()).toEqual(['b1']);
    expect(b.tick()).toEqual(['a2']);
    expect(b.tick()).toEqual(['b2']);
  });

  it('a new high-priority item jumps ahead of queued low-priority work', () => {
    const b = new LeakyBucket<string>({ leakPerTick: 1 });
    b.submit('batch1', { client: 'etl' });
    b.submit('batch2', { client: 'etl' });
    expect(b.tick()).toEqual(['batch1']);
    b.submit('checkout', { client: 'web', priority: 10 });
    expect(b.tick()).toEqual(['checkout']);
    expect(b.tick()).toEqual(['batch2']);
  });

  it('maxQueue counts items across all priorities and clients', () => {
    const b = new LeakyBucket<string>({ leakPerTick: 1, maxQueue: 2 });
    b.submit('a', { client: 'x', priority: 1 });
    b.submit('b', { client: 'y', priority: 2 });
    expect(b.submit('c', { client: 'z', priority: 3 })).toBe(false);
    expect(() => b.submit('d', { priority: Number.NaN })).toThrow(RangeError);
  });
});
