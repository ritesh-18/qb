import { describe, it, expect, beforeEach } from 'vitest';
import { RpmTpmLimiter, FairScheduler } from '../src/index';

let clock = 0;
const now = () => clock;
beforeEach(() => { clock = 0; });

describe('L1 · requests per minute', () => {
  it('allows rpm requests, then returns null', () => {
    const l = new RpmTpmLimiter({ rpm: 2, now });
    const a = l.tryAcquire();
    expect(a).toMatchObject({ id: 1, at: 0, estimatedTokens: 0 });
    expect(l.tryAcquire()).not.toBeNull();
    expect(l.tryAcquire()).toBeNull();
    expect(l.usage()).toEqual({ requests: 2, tokens: 0 });
  });

  it('is a sliding window: a slot frees exactly 60s after its request', () => {
    const l = new RpmTpmLimiter({ rpm: 3, now });
    for (const t of [0, 10_000, 20_000]) { clock = t; expect(l.tryAcquire()).not.toBeNull(); }
    clock = 59_999;
    expect(l.tryAcquire()).toBeNull();
    clock = 60_000;
    expect(l.tryAcquire()).not.toBeNull(); // the t=0 request has left the window
    clock = 60_001;
    expect(l.tryAcquire()).toBeNull();
  });

  it('a custom window works the same way', () => {
    const l = new RpmTpmLimiter({ rpm: 1, now, windowMs: 1000 });
    expect(l.tryAcquire()).not.toBeNull();
    clock = 999;
    expect(l.tryAcquire()).toBeNull();
    clock = 1000;
    expect(l.tryAcquire()).not.toBeNull();
  });

  it('rejects a non-positive rpm', () => {
    expect(() => new RpmTpmLimiter({ rpm: 0, now })).toThrow(RangeError);
  });

  it('handles 100k calls quickly', () => {
    const l = new RpmTpmLimiter({ rpm: 1000, tpm: 1_000_000, now });
    const start = performance.now();
    let granted = 0;
    for (let i = 0; i < 100_000; i++) { clock = i; if (l.tryAcquire(10)) granted++; }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(granted).toBeGreaterThan(1000);
  });
});

describe('L2 · tokens per minute with reserve and reconcile', () => {
  it('reserves estimated tokens against tpm', () => {
    const l = new RpmTpmLimiter({ rpm: 100, tpm: 1000, now });
    expect(l.tryAcquire(600)).not.toBeNull();
    expect(l.tryAcquire(500)).toBeNull();
    expect(l.tryAcquire(400)).not.toBeNull();
    expect(l.usage()).toEqual({ requests: 2, tokens: 1000 });
  });

  it('rejects estimates that can never fit, or are negative', () => {
    const l = new RpmTpmLimiter({ rpm: 10, tpm: 1000, now });
    expect(() => l.tryAcquire(1001)).toThrow(RangeError);
    expect(() => l.tryAcquire(-1)).toThrow(RangeError);
  });

  it('reconcile refunds an over-estimate and charges an under-estimate', () => {
    const l = new RpmTpmLimiter({ rpm: 100, tpm: 1000, now });
    const a = l.tryAcquire(800)!;
    expect(l.tryAcquire(700)).toBeNull();
    l.reconcile(a, 200);
    expect(l.tryAcquire(700)).not.toBeNull();
    const b = new RpmTpmLimiter({ rpm: 100, tpm: 1000, now });
    const lease = b.tryAcquire(100)!;
    b.reconcile(lease, 1200);
    expect(b.usage().tokens).toBe(1200);
    expect(b.tryAcquire(0)).toBeNull();
  });

  it('reconciling twice throws; reconciling an expired lease is a no-op', () => {
    const l = new RpmTpmLimiter({ rpm: 10, tpm: 1000, now });
    const a = l.tryAcquire(100)!;
    l.reconcile(a, 50);
    expect(() => l.reconcile(a, 60)).toThrow(/already reconciled/);
    const b = l.tryAcquire(100)!;
    clock = 60_000;
    expect(() => l.reconcile(b, 999)).not.toThrow();
    expect(l.usage()).toEqual({ requests: 0, tokens: 0 });
  });

  it('waitTimeMs says when the request would fit', () => {
    const l = new RpmTpmLimiter({ rpm: 2, tpm: 1000, now });
    l.tryAcquire(600);
    clock = 1000;
    l.tryAcquire(300);
    clock = 2000;
    expect(l.waitTimeMs(0)).toBe(58_000);  // rpm: the t=0 request must expire
    const t = new RpmTpmLimiter({ rpm: 10, tpm: 1000, now });
    clock = 0; t.tryAcquire(600);
    clock = 1000; t.tryAcquire(300);
    clock = 2000;
    expect(t.waitTimeMs(100)).toBe(0);
    expect(t.waitTimeMs(500)).toBe(58_000); // freeing the 600 is enough
    expect(t.waitTimeMs(1000)).toBe(59_000); // both must expire
  });
});

describe('L3 · per-model limits and fair queueing', () => {
  it('serves tenants round-robin, not first come first served', async () => {
    const s = new FairScheduler({ limits: { gpt: { rpm: 3 } }, now });
    const leases = [1, 2, 3, 4, 5].map(() => s.submit('A', 'gpt', 0));
    const b = s.submit('B', 'gpt', 0);
    expect(s.pump().map((g) => g.tenant)).toEqual(['A', 'B', 'A']);
    expect((await b).id).toBeGreaterThan(0);
    expect((await leases[0]!).id).toBe(1);
    expect(s.queueLength('A')).toBe(3);
    expect(s.queueLength()).toBe(3);
  });

  it('a flood from one tenant cannot starve another', () => {
    const s = new FairScheduler({ limits: { gpt: { rpm: 2 } }, now });
    for (let i = 0; i < 100; i++) void s.submit('noisy', 'gpt', 0);
    void s.submit('quiet', 'gpt', 0);
    expect(s.pump().map((g) => g.tenant)).toEqual(['noisy', 'quiet']);
  });

  it('each model has its own limits, and each tenant stays FIFO', () => {
    const s = new FairScheduler({ limits: { big: { rpm: 1 }, small: { rpm: 5 } }, now });
    void s.submit('A', 'big', 0);
    void s.submit('A', 'big', 0);
    void s.submit('A', 'small', 0); // stuck behind A's second 'big'
    void s.submit('B', 'small', 0);
    void s.submit('B', 'small', 0);
    const g = s.pump();
    expect(g.map((x) => `${x.tenant}:${x.model}`)).toEqual(['A:big', 'B:small', 'B:small']);
    clock = 60_000;
    expect(s.pump().map((x) => `${x.tenant}:${x.model}`)).toEqual(['A:big', 'A:small']);
  });

  it('rejects unknown models and requests too big for the model', async () => {
    const s = new FairScheduler({ limits: { gpt: { rpm: 10, tpm: 1000 } }, now });
    await expect(s.submit('A', 'nope', 1)).rejects.toThrow(/unknown model/);
    await expect(s.submit('A', 'gpt', 5000)).rejects.toThrow(RangeError);
  });

  it('reconcile through the scheduler frees tokens for waiting tenants', () => {
    const s = new FairScheduler({ limits: { gpt: { rpm: 10, tpm: 1000 } }, now });
    void s.submit('A', 'gpt', 900);
    const [first] = s.pump();
    void s.submit('B', 'gpt', 500);
    expect(s.pump()).toEqual([]);
    s.reconcile('gpt', first!.lease, 100);
    expect(s.pump().map((g) => g.tenant)).toEqual(['B']);
  });
});
