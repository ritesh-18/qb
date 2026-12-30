import { describe, it, expect } from 'vitest';
import { LeaseStore, FencedStorage, Candidate, StaleTokenError, NotLeaderError } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

describe('L1 · acquire a lease, single leader', () => {
  it('the first caller gets the lease; others are refused while it is valid', () => {
    const clock = fakeClock(1000);
    const store = new LeaseStore({ now: clock.now });
    expect(store.tryAcquire('scheduler', 'node-a', 5000)).toEqual({
      name: 'scheduler',
      holder: 'node-a',
      token: 1,
      expiresAt: 6000,
    });
    expect(store.tryAcquire('scheduler', 'node-b', 5000)).toBeNull();
    expect(store.current('scheduler')?.holder).toBe('node-a');
  });

  it('different lease names are independent', () => {
    const store = new LeaseStore({ now: () => 0 });
    expect(store.tryAcquire('scheduler', 'a', 100)?.token).toBe(1);
    expect(store.tryAcquire('billing', 'b', 100)?.token).toBe(1);
  });

  it('the holder acquiring again extends the same lease', () => {
    const clock = fakeClock();
    const store = new LeaseStore({ now: clock.now });
    store.tryAcquire('job', 'a', 100);
    clock.advance(50);
    expect(store.tryAcquire('job', 'a', 100)).toMatchObject({ token: 1, expiresAt: 150 });
  });

  it('release frees the lease for others, and only the holder can release', () => {
    const store = new LeaseStore({ now: () => 0 });
    store.tryAcquire('job', 'a', 100);
    expect(store.release('job', 'b')).toBe(false);
    expect(store.release('job', 'a')).toBe(true);
    expect(store.current('job')).toBeNull();
    expect(store.tryAcquire('job', 'b', 100)?.holder).toBe('b');
  });

  it('rejects invalid ttl and returns copies', () => {
    const store = new LeaseStore({ now: () => 0 });
    expect(() => store.tryAcquire('job', 'a', 0)).toThrow(RangeError);
    const lease = store.tryAcquire('job', 'a', 100)!;
    lease.holder = 'evil';
    expect(store.current('job')?.holder).toBe('a');
  });
});

describe('L2 · renew, expiry, takeover with fencing tokens', () => {
  it('renew extends the lease for the current holder and token', () => {
    const clock = fakeClock();
    const store = new LeaseStore({ now: clock.now });
    const lease = store.tryAcquire('job', 'a', 100)!;
    clock.advance(90);
    expect(store.renew('job', 'a', lease.token, 100)).toMatchObject({ token: 1, expiresAt: 190 });
    expect(store.renew('job', 'b', lease.token, 100)).toBeNull();
    expect(store.renew('job', 'a', 99, 100)).toBeNull();
  });

  it('the lease expires exactly at expiresAt', () => {
    const clock = fakeClock();
    const store = new LeaseStore({ now: clock.now });
    store.tryAcquire('job', 'a', 100);
    clock.advance(99);
    expect(store.current('job')).not.toBeNull();
    clock.advance(1);
    expect(store.current('job')).toBeNull();
  });

  it('after expiry another node takes over with a higher token', () => {
    const clock = fakeClock();
    const store = new LeaseStore({ now: clock.now });
    const a = store.tryAcquire('job', 'a', 100)!;
    clock.advance(100);
    const b = store.tryAcquire('job', 'b', 100)!;
    expect(b.token).toBe(2);
    expect(store.renew('job', 'a', a.token, 100)).toBeNull();
  });

  it('an expired lease cannot be renewed even if nobody took it; re-acquiring gives a new token', () => {
    const clock = fakeClock();
    const store = new LeaseStore({ now: clock.now });
    const first = store.tryAcquire('job', 'a', 100)!;
    clock.advance(150);
    expect(store.renew('job', 'a', first.token, 100)).toBeNull();
    expect(store.tryAcquire('job', 'a', 100)?.token).toBe(2);
  });

  it('tokens keep increasing after release', () => {
    const store = new LeaseStore({ now: () => 0 });
    store.tryAcquire('job', 'a', 100);
    store.release('job', 'a');
    store.tryAcquire('job', 'a', 100);
    store.release('job', 'a');
    expect(store.tryAcquire('job', 'b', 100)?.token).toBe(3);
  });
});

describe('L3 · stale leaders are fenced off by storage', () => {
  it('storage rejects a token lower than the highest it has seen', () => {
    const s = new FencedStorage();
    s.write('k', 'v1', 1);
    s.write('k', 'v2', 1); // the same leader can write many times
    s.write('k', 'v3', 2);
    expect(() => s.write('k', 'stale', 1)).toThrow(StaleTokenError);
    expect(s.read('k')).toBe('v3');
    expect(s.highestToken()).toBe(2);
    expect(() => s.write('k', 'x', 0)).toThrow(RangeError);
  });

  it('candidates elect one leader and renew on tick', () => {
    const clock = fakeClock();
    const store = new LeaseStore({ now: clock.now });
    const a = new Candidate('a', store, { leaseName: 'job', ttlMs: 100 });
    const b = new Candidate('b', store, { leaseName: 'job', ttlMs: 100 });
    expect(a.tick()).toBe(true);
    expect(b.tick()).toBe(false);
    for (let i = 0; i < 5; i++) {
      clock.advance(40);
      expect(a.tick()).toBe(true);
      expect(b.tick()).toBe(false);
    }
    expect(a.token()).toBe(1);
    expect(b.token()).toBeNull();
  });

  it('a paused leader that wakes up cannot corrupt storage (the GC pause scenario)', () => {
    const clock = fakeClock();
    const store = new LeaseStore({ now: clock.now });
    const storage = new FencedStorage();
    const a = new Candidate('a', store, { leaseName: 'job', ttlMs: 100 });
    const b = new Candidate('b', store, { leaseName: 'job', ttlMs: 100 });

    a.tick();
    a.write(storage, 'balance', 100);

    clock.advance(500); // a is paused (GC, VM migration) and its lease expires
    expect(b.tick()).toBe(true);
    expect(b.token()).toBe(2);
    b.write(storage, 'balance', 200);

    expect(a.isLeader()).toBe(true); // a still believes it is the leader
    expect(() => a.write(storage, 'balance', 999)).toThrow(StaleTokenError);
    expect(storage.read('balance')).toBe(200);

    expect(a.tick()).toBe(false); // on its next tick it learns the truth
    expect(() => a.write(storage, 'balance', 999)).toThrow(NotLeaderError);
  });

  it('resign hands leadership over immediately', () => {
    const clock = fakeClock();
    const store = new LeaseStore({ now: clock.now });
    const a = new Candidate('a', store, { leaseName: 'job', ttlMs: 10_000 });
    const b = new Candidate('b', store, { leaseName: 'job', ttlMs: 10_000 });
    a.tick();
    a.resign();
    expect(a.isLeader()).toBe(false);
    expect(b.tick()).toBe(true);
    expect(b.token()).toBe(2);
  });
});
