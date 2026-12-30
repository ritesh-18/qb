import { describe, it, expect } from 'vitest';
import { HashShardRouter, RangeShardRouter, ReshardingStore, fnv1a } from '../src/index';

const keys = (n: number, prefix = 'user:') => Array.from({ length: n }, (_, i) => `${prefix}${i}`);

describe('L1 · hash-based sharding', () => {
  it('fnv1a matches the published 32-bit test vectors', () => {
    expect(fnv1a('')).toBe(0x811c9dc5);
    expect(fnv1a('a')).toBe(0xe40c292c);
    expect(fnv1a('foobar')).toBe(0xbf9cf968);
  });

  it('routes the same key to the same shard, always in range', () => {
    const r = new HashShardRouter(8);
    for (const k of keys(500)) {
      const s = r.shardFor(k);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThan(8);
      expect(r.shardFor(k)).toBe(s);
    }
  });

  it('spreads keys roughly evenly', () => {
    const counts = new HashShardRouter(4).distribution(keys(10_000));
    expect(counts.reduce((a, b) => a + b, 0)).toBe(10_000);
    for (const c of counts) {
      expect(c).toBeGreaterThan(2000);
      expect(c).toBeLessThan(3000);
    }
  });

  it('accepts a custom hash function', () => {
    const r = new HashShardRouter(3, (k) => k.length);
    expect(r.shardFor('abcd')).toBe(1);
    expect(r.distribution(['a', 'bb', 'ccc', 'dddd'])).toEqual([1, 2, 1]);
  });

  it('rejects a shard count below 1', () => {
    expect(() => new HashShardRouter(0)).toThrow(RangeError);
    expect(() => new HashShardRouter(2.5)).toThrow(RangeError);
  });
});

describe('L2 · range-based shards with splits', () => {
  it('starts with one shard covering everything', () => {
    const r = new RangeShardRouter({ maxKeysPerShard: 4 });
    expect(r.shards()).toEqual([{ id: 'shard-0', start: '', end: null, count: 0 }]);
    expect(r.shardFor('anything')).toBe('shard-0');
  });

  it('splits at the median key when a shard grows too big', () => {
    const r = new RangeShardRouter({ maxKeysPerShard: 4 });
    for (const k of ['d', 'a', 'e', 'b', 'c']) r.insert(k);
    expect(r.shards()).toEqual([
      { id: 'shard-0', start: '', end: 'c', count: 2 },
      { id: 'shard-1', start: 'c', end: null, count: 3 },
    ]);
    expect(r.shardFor('bb')).toBe('shard-0');
    expect(r.shardFor('c')).toBe('shard-1');
    expect(r.shardFor('zzz')).toBe('shard-1');
  });

  it('inserting a duplicate key does not grow or split a shard', () => {
    const r = new RangeShardRouter({ maxKeysPerShard: 2 });
    r.insert('a');
    r.insert('b');
    r.insert('a');
    r.insert('b');
    expect(r.shards()).toHaveLength(1);
    expect(r.shards()[0]!.count).toBe(2);
  });

  it('keeps shards contiguous and within the limit under sequential inserts', () => {
    const r = new RangeShardRouter({ maxKeysPerShard: 4 });
    for (let i = 0; i < 40; i++) r.insert(`order:${String(i).padStart(4, '0')}`);
    const shards = r.shards();
    expect(shards.length).toBeGreaterThanOrEqual(10);
    expect(shards[0]!.start).toBe('');
    expect(shards[shards.length - 1]!.end).toBeNull();
    for (let i = 0; i + 1 < shards.length; i++) expect(shards[i]!.end).toBe(shards[i + 1]!.start);
    for (const s of shards) expect(s.count).toBeLessThanOrEqual(4);
    expect(shards.reduce((a, s) => a + s.count, 0)).toBe(40);
  });

  it('remove reports whether the key existed', () => {
    const r = new RangeShardRouter({ maxKeysPerShard: 4 });
    r.insert('x');
    expect(r.remove('x')).toBe(true);
    expect(r.remove('x')).toBe(false);
    expect(r.shards()[0]!.count).toBe(0);
  });
});

describe('L3 · resharding with double-writes and backfill', () => {
  it('plan shows modulo hashing moves most keys', () => {
    const s = new ReshardingStore({ from: 4, to: 5 });
    for (const k of keys(2000)) s.write(k, 'v');
    const { total, moving } = s.plan();
    expect(total).toBe(2000);
    expect(moving / total).toBeGreaterThan(0.7);

    const doubling = new ReshardingStore({ from: 4, to: 8 });
    for (const k of keys(2000)) doubling.write(k, 'v');
    const p = doubling.plan();
    expect(p.moving / p.total).toBeGreaterThan(0.4);
    expect(p.moving / p.total).toBeLessThan(0.6);
  });

  it('writes go to old only, then both, then new only', () => {
    const s = new ReshardingStore({ from: 2, to: 3 });
    s.write('a', '1');
    expect(s.inspect('a')).toEqual({ old: '1' });
    s.start();
    expect(s.phase).toBe('migrating');
    s.write('b', '2');
    expect(s.inspect('b')).toEqual({ old: '2', new: '2' });
    s.backfill(10);
    s.cutover();
    s.write('c', '3');
    expect(s.inspect('c')).toEqual({ new: '3' });
    expect(s.read('a')).toBe('1');
  });

  it('backfill copies in batches and reports progress', () => {
    const s = new ReshardingStore({ from: 2, to: 3 });
    for (const k of keys(10)) s.write(k, `v-${k}`);
    s.start();
    expect(s.progress()).toEqual({ copied: 0, total: 10, percent: 0 });
    expect(s.backfill(3)).toBe(3);
    expect(s.progress()).toEqual({ copied: 3, total: 10, percent: 30 });
    expect(s.backfill(100)).toBe(7);
    expect(s.backfill(5)).toBe(0);
    expect(s.progress().percent).toBe(100);
    expect(s.verify()).toEqual([]);
  });

  it('backfill never overwrites a newer double-written value', () => {
    const s = new ReshardingStore({ from: 2, to: 3 });
    s.write('k', 'old');
    s.start();
    s.write('k', 'new'); // double-write during migration
    s.backfill(10);
    expect(s.inspect('k')).toEqual({ old: 'new', new: 'new' });
  });

  it('reads stay on the old cluster until cutover', () => {
    const s = new ReshardingStore({ from: 2, to: 3 });
    s.write('k', 'v');
    s.start();
    expect(s.read('k')).toBe('v'); // new cluster doesn't have it yet
    expect(s.verify()).toEqual(['k']);
  });

  it('refuses to cut over before backfill completes, or to start twice', () => {
    const s = new ReshardingStore({ from: 2, to: 3 });
    for (const k of keys(5)) s.write(k, 'v');
    expect(() => s.cutover()).toThrow(/phase idle/);
    s.start();
    expect(() => s.start()).toThrow(/phase migrating/);
    s.backfill(2);
    expect(() => s.cutover()).toThrow(/backfill/);
    expect(() => s.backfill(0)).toThrow(RangeError);
    s.backfill(3);
    s.cutover();
    expect(s.phase).toBe('done');
    expect(() => s.backfill(1)).toThrow(/migrating/);
  });

  it('an empty migration is 100% done immediately', () => {
    const s = new ReshardingStore({ from: 1, to: 2 });
    s.start();
    expect(s.progress()).toEqual({ copied: 0, total: 0, percent: 100 });
    s.cutover();
    expect(s.phase).toBe('done');
  });
});
