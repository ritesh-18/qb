import { describe, it, expect, vi } from 'vitest';
import { VersionedStore, ConflictError, backoffDelay } from '../src/index';

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

async function flush() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

// An increment that pauses at a gate after reading. The test decides when each one continues,
// which lets us force "both read before either writes".
function gatedIncrement(gate: Promise<void>, calls: number[] = []) {
  return async (v: number | undefined) => {
    calls.push(v ?? 0);
    await gate;
    return (v ?? 0) + 1;
  };
}

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('L1 · versioned store with compareAndSet', () => {
  it('get returns undefined for a missing key', () => {
    const s = new VersionedStore<number>();
    expect(s.get('x')).toBeUndefined();
  });

  it('version 0 means "create": new keys start at version 1', () => {
    const s = new VersionedStore<string>();
    expect(s.compareAndSet('k', 0, 'a')).toBe(true);
    expect(s.get('k')).toEqual({ value: 'a', version: 1 });
    expect(s.compareAndSet('k', 0, 'b')).toBe(false); // already exists
  });

  it('succeeds only with the current version and bumps it', () => {
    const s = new VersionedStore<string>();
    s.compareAndSet('k', 0, 'a');
    expect(s.compareAndSet('k', 1, 'b')).toBe(true);
    expect(s.compareAndSet('k', 1, 'c')).toBe(false); // stale
    expect(s.compareAndSet('k', 3, 'c')).toBe(false); // from the future
    expect(s.get('k')).toEqual({ value: 'b', version: 2 });
  });

  it('set() writes unconditionally and returns the new version', () => {
    const s = new VersionedStore<number>();
    expect(s.set('n', 10)).toBe(1);
    expect(s.set('n', 20)).toBe(2);
    expect(s.get('n')).toEqual({ value: 20, version: 2 });
  });

  it('get() returns a copy, so callers cannot change the stored version', () => {
    const s = new VersionedStore<number>();
    s.set('n', 1);
    const snap = s.get('n')!;
    snap.version = 99;
    expect(s.get('n')!.version).toBe(1);
  });
});

describe('L2 · update with retry, and the lost update', () => {
  it('unsafeUpdate loses an update when two writers interleave', async () => {
    const s = new VersionedStore<number>();
    s.set('likes', 0);
    const g1 = deferred();
    const g2 = deferred();
    const p1 = s.unsafeUpdate('likes', gatedIncrement(g1.promise));
    const p2 = s.unsafeUpdate('likes', gatedIncrement(g2.promise));
    g1.resolve();
    await p1;
    g2.resolve();
    await p2;
    expect(s.get('likes')!.value).toBe(1); // two increments, but one was lost
  });

  it('update() with CAS keeps both increments under the same interleaving', async () => {
    const s = new VersionedStore<number>();
    s.set('likes', 0);
    const g1 = deferred();
    const g2 = deferred();
    const seen2: number[] = [];
    const p1 = s.update('likes', gatedIncrement(g1.promise));
    const p2 = s.update('likes', gatedIncrement(g2.promise, seen2));
    g1.resolve();
    expect((await p1).attempts).toBe(1);
    g2.resolve();
    const r2 = await p2;
    expect(r2).toEqual({ value: 2, version: 3, attempts: 2 });
    expect(seen2).toEqual([0, 1]); // the retry re-read the fresh value
  });

  it('update() creates a missing key', async () => {
    const s = new VersionedStore<number>();
    const r = await s.update('n', (v) => (v ?? 0) + 5);
    expect(r).toEqual({ value: 5, version: 1, attempts: 1 });
  });

  it('throws ConflictError after maxRetries + 1 attempts', async () => {
    const s = new VersionedStore<number>();
    s.set('hot', 0);
    // A competing writer sneaks in after every read.
    const fn = async (v: number | undefined) => {
      s.set('hot', 100);
      return (v ?? 0) + 1;
    };
    const err = await s.update('hot', fn, { maxRetries: 2 }).catch((e) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as ConflictError).attempts).toBe(3);
    expect((err as ConflictError).key).toBe('hot');
  });

  it('many concurrent updates all land: no lost increments', async () => {
    const s = new VersionedStore<number>();
    s.set('c', 0);
    const gates = Array.from({ length: 10 }, () => deferred());
    const all = gates.map((g) => s.update('c', gatedIncrement(g.promise), { maxRetries: 20 }));
    for (const g of [...gates].reverse()) {
      g.resolve();
      await flush();
    }
    await Promise.all(all);
    expect(s.get('c')!.value).toBe(10);
  });

  it('rejects a negative maxRetries', async () => {
    const s = new VersionedStore<number>();
    await expect(s.update('x', () => 1, { maxRetries: -1 })).rejects.toThrow(RangeError);
  });
});

describe('L3 · backoff with jitter, metrics, multi-key CAS', () => {
  it('backoffDelay uses full jitter with an exponential cap', () => {
    const b = { baseMs: 100, maxMs: 300 };
    const half = () => 0.5;
    expect([1, 2, 3, 4].map((n) => backoffDelay(n, b, half))).toEqual([50, 100, 150, 150]);
    expect(backoffDelay(3, b, () => 0)).toBe(0);
  });

  it('update sleeps with the injected sleep and random between retries', async () => {
    const s = new VersionedStore<number>();
    s.set('k', 0);
    let conflictsLeft = 3;
    const fn = (v: number | undefined) => {
      if (conflictsLeft-- > 0) s.set('k', 0); // force a conflict
      return (v ?? 0) + 1;
    };
    const sleep = vi.fn(async (_ms: number) => {});
    const r = await s.update('k', fn, { backoff: { baseMs: 10, maxMs: 1000 }, sleep, random: () => 0.5 });
    expect(r.attempts).toBe(4);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([5, 10, 20]);
  });

  it('does not sleep when there is no conflict', async () => {
    const s = new VersionedStore<number>();
    const sleep = vi.fn(async (_ms: number) => {});
    await s.update('k', () => 1, { backoff: { baseMs: 10, maxMs: 100 }, sleep });
    expect(sleep).not.toHaveBeenCalled();
  });

  it('metrics count updates, conflicts, retries and failures', async () => {
    const s = new VersionedStore<number>();
    s.set('a', 0);
    await s.update('a', (v) => (v ?? 0) + 1);
    let once = true;
    await s.update('a', (v) => {
      if (once) { once = false; s.set('a', 50); }
      return (v ?? 0) + 1;
    });
    await s.update('a', (v) => { s.set('a', 0); return (v ?? 0) + 1; }, { maxRetries: 1 }).catch(() => {});
    expect(s.metrics()).toEqual({ updates: 2, conflicts: 3, retries: 2, failures: 1 });
  });

  it('compareAndSetMany applies all writes or none', () => {
    const s = new VersionedStore<number>();
    s.set('alice', 100);
    s.set('bob', 50);
    // Transfer 30 from alice to bob.
    expect(
      s.compareAndSetMany([
        { key: 'alice', expectedVersion: 1, value: 70 },
        { key: 'bob', expectedVersion: 1, value: 80 },
      ]),
    ).toBe(true);
    // One stale version: nothing changes.
    expect(
      s.compareAndSetMany([
        { key: 'alice', expectedVersion: 2, value: 0 },
        { key: 'bob', expectedVersion: 1, value: 999 },
      ]),
    ).toBe(false);
    expect(s.get('alice')).toEqual({ value: 70, version: 2 });
    expect(s.get('bob')).toEqual({ value: 80, version: 2 });
  });

  it('compareAndSetMany can create keys and rejects duplicate keys', () => {
    const s = new VersionedStore<string>();
    expect(s.compareAndSetMany([{ key: 'x', expectedVersion: 0, value: 'new' }])).toBe(true);
    expect(() =>
      s.compareAndSetMany([
        { key: 'x', expectedVersion: 1, value: 'a' },
        { key: 'x', expectedVersion: 1, value: 'b' },
      ]),
    ).toThrow(RangeError);
    expect(s.get('x')).toEqual({ value: 'new', version: 1 });
  });

  it('random transfers with seeded interleavings never create or destroy money', async () => {
    const s = new VersionedStore<number>();
    const accounts = ['a', 'b', 'c'];
    for (const a of accounts) s.set(a, 100);
    const rnd = seeded(7);
    const transfer = async () => {
      for (let attempt = 0; attempt < 50; attempt++) {
        const from = accounts[Math.floor(rnd() * 3)]!;
        const to = accounts[(accounts.indexOf(from) + 1) % 3]!;
        const f = s.get(from)!;
        const t = s.get(to)!;
        for (let i = Math.floor(rnd() * 3); i > 0; i--) await Promise.resolve(); // random interleaving
        const amt = Math.min(f.value, 10);
        if (
          s.compareAndSetMany([
            { key: from, expectedVersion: f.version, value: f.value - amt },
            { key: to, expectedVersion: t.version, value: t.value + amt },
          ])
        ) return;
      }
    };
    await Promise.all(Array.from({ length: 30 }, transfer));
    const total = accounts.reduce((sum, a) => sum + s.get(a)!.value, 0);
    expect(total).toBe(300);
  });
});
