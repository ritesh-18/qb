import { describe, it, expect, vi, afterEach } from 'vitest';
import { LockManager, LockError, DeadlockError, LockTimeoutError } from '../src/index';

async function flush() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

function track<T>(p: Promise<T>) {
  const state: { settled: boolean; ok?: boolean; error?: unknown } = { settled: false };
  p.then(
    () => { state.settled = true; state.ok = true; },
    (e) => { state.settled = true; state.ok = false; state.error = e; },
  );
  return state;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('L1 · exclusive locks with a FIFO wait queue', () => {
  it('grants a free lock immediately and makes others wait', async () => {
    const lm = new LockManager();
    await lm.acquire('T1', 'A');
    const t2 = track(lm.acquire('T2', 'A'));
    await flush();
    expect(t2.settled).toBe(false);
    expect(lm.holders('A')).toEqual(['T1']);
    expect(lm.queue('A')).toEqual(['T2']);
    lm.release('T1', 'A');
    await flush();
    expect(t2.ok).toBe(true);
    expect(lm.holders('A')).toEqual(['T2']);
  });

  it('hands the lock to waiters in FIFO order', async () => {
    const lm = new LockManager();
    await lm.acquire('T1', 'A');
    const order: string[] = [];
    const p2 = lm.acquire('T2', 'A').then(() => order.push('T2'));
    const p3 = lm.acquire('T3', 'A').then(() => order.push('T3'));
    lm.release('T1', 'A');
    await p2;
    lm.release('T2', 'A');
    await p3;
    expect(order).toEqual(['T2', 'T3']);
  });

  it('re-acquiring a lock you already hold resolves immediately', async () => {
    const lm = new LockManager();
    await lm.acquire('T1', 'A');
    await lm.acquire('T1', 'A');
    expect(lm.holders('A')).toEqual(['T1']);
  });

  it('release of a lock you do not hold throws LockError', async () => {
    const lm = new LockManager();
    expect(() => lm.release('T1', 'A')).toThrow(LockError);
    await lm.acquire('T1', 'A');
    expect(() => lm.release('T2', 'A')).toThrow(LockError);
  });

  it('a transaction can only wait for one lock at a time', async () => {
    const lm = new LockManager();
    await lm.acquire('T1', 'A');
    await lm.acquire('T1', 'B');
    void lm.acquire('T2', 'A').catch(() => {});
    await expect(lm.acquire('T2', 'B')).rejects.toBeInstanceOf(LockError);
  });

  it('releaseAll frees every lock and cancels the pending request', async () => {
    const lm = new LockManager();
    await lm.acquire('T1', 'A');
    await lm.acquire('T2', 'B');
    const pending = lm.acquire('T2', 'A').catch((e) => e);
    const t3 = track(lm.acquire('T3', 'B'));
    lm.releaseAll('T2');
    expect(await pending).toBeInstanceOf(LockError);
    await flush();
    expect(t3.ok).toBe(true);
    expect(lm.queue('A')).toEqual([]);
  });
});

describe('L2 · wait-for graph, deadlock detection, youngest victim', () => {
  it('builds the wait-for graph from holders and the queue', async () => {
    const lm = new LockManager();
    await lm.acquire('T1', 'A');
    void lm.acquire('T2', 'A').catch(() => {});
    void lm.acquire('T3', 'A').catch(() => {});
    expect(lm.waitForGraph()).toEqual({ T2: ['T1'], T3: ['T1', 'T2'] });
  });

  it('detects a two-transaction deadlock and aborts the youngest (here, the requester)', async () => {
    const lm = new LockManager();
    await lm.acquire('T1', 'A');
    await lm.acquire('T2', 'B');
    const t1 = track(lm.acquire('T1', 'B'));
    const err = await lm.acquire('T2', 'A').catch((e) => e);
    expect(err).toBeInstanceOf(DeadlockError);
    expect((err as DeadlockError).victim).toBe('T2');
    await flush();
    expect(t1.ok).toBe(true); // T2's locks were released, so T1 continues
    expect(lm.holders('B')).toEqual(['T1']);
  });

  it('the victim can be an older waiter rather than the requester', async () => {
    const lm = new LockManager();
    await lm.acquire('T1', 'A'); // T1 is born first (oldest)
    await lm.acquire('T2', 'B');
    const t2 = lm.acquire('T2', 'A').catch((e) => e); // T2 waits for T1
    const t1 = track(lm.acquire('T1', 'B')); // closes the cycle
    const e = (await t2) as DeadlockError;
    expect(e).toBeInstanceOf(DeadlockError);
    expect(e.victim).toBe('T2');
    await flush();
    expect(t1.ok).toBe(true);
  });

  it('detects a three-way cycle', async () => {
    const lm = new LockManager();
    await lm.acquire('T1', 'A');
    await lm.acquire('T2', 'B');
    await lm.acquire('T3', 'C');
    const p1 = track(lm.acquire('T1', 'B'));
    const p2 = track(lm.acquire('T2', 'C'));
    const e3 = await lm.acquire('T3', 'A').catch((e) => e);
    expect((e3 as DeadlockError).victim).toBe('T3');
    await flush();
    expect(p2.ok).toBe(true); // T2 got C from the aborted T3
    expect(p1.settled).toBe(false); // T1 still waits for T2, which is fine: no cycle
    expect(lm.waitForGraph()).toEqual({ T1: ['T2'] });
  });

  it('no false positives: a plain wait chain is not a deadlock', async () => {
    const lm = new LockManager();
    await lm.acquire('T1', 'A');
    await lm.acquire('T2', 'B');
    const p2 = track(lm.acquire('T2', 'A'));
    const p3 = track(lm.acquire('T3', 'B'));
    await flush();
    expect(p2.settled).toBe(false);
    expect(p3.settled).toBe(false);
    lm.releaseAll('T1');
    await flush();
    expect(p2.ok).toBe(true);
  });
});

describe('L3 · shared/exclusive locks, upgrades, timeouts and the cycle path', () => {
  it('shared locks are compatible with each other but not with exclusive', async () => {
    const lm = new LockManager();
    await lm.acquire('R1', 'doc', 'S');
    await lm.acquire('R2', 'doc', 'S');
    expect(lm.holders('doc')).toEqual(['R1', 'R2']);
    const w = track(lm.acquire('W', 'doc', 'X'));
    lm.release('R1', 'doc');
    await flush();
    expect(w.settled).toBe(false);
    lm.release('R2', 'doc');
    await flush();
    expect(w.ok).toBe(true);
  });

  it('a reader does not barge past a waiting writer (no writer starvation)', async () => {
    const lm = new LockManager();
    await lm.acquire('R1', 'doc', 'S');
    void lm.acquire('W', 'doc', 'X').catch(() => {});
    const r2 = track(lm.acquire('R2', 'doc', 'S'));
    await flush();
    expect(r2.settled).toBe(false);
    expect(lm.waitForGraph()).toEqual({ R2: ['W'], W: ['R1'] });
  });

  it('upgrades S to X immediately when it is the only holder, and waits otherwise', async () => {
    const lm = new LockManager();
    await lm.acquire('T1', 'R', 'S');
    await lm.acquire('T1', 'R', 'X');
    expect(lm.holders('R')).toEqual(['T1']);
    lm.release('T1', 'R');

    await lm.acquire('T1', 'R', 'S');
    await lm.acquire('T2', 'R', 'S');
    const up = track(lm.acquire('T1', 'R', 'X'));
    await flush();
    expect(up.settled).toBe(false);
    lm.release('T2', 'R');
    await flush();
    expect(up.ok).toBe(true);
  });

  it('two readers upgrading at once is a deadlock; the youngest is aborted', async () => {
    const lm = new LockManager();
    await lm.acquire('T1', 'R', 'S');
    await lm.acquire('T2', 'R', 'S');
    const up1 = track(lm.acquire('T1', 'R', 'X'));
    const e = await lm.acquire('T2', 'R', 'X').catch((err) => err);
    expect(e).toBeInstanceOf(DeadlockError);
    expect((e as DeadlockError).cycle).toEqual(['T2', 'T1']);
    await flush();
    expect(up1.ok).toBe(true);
  });

  it('reports the cycle path in wait-for order, starting at the requester', async () => {
    const lm = new LockManager();
    await lm.acquire('T1', 'A');
    await lm.acquire('T2', 'B');
    await lm.acquire('T3', 'C');
    void lm.acquire('T1', 'B').catch(() => {});
    void lm.acquire('T2', 'C').catch(() => {});
    const e = (await lm.acquire('T3', 'A').catch((err) => err)) as DeadlockError;
    expect(e.cycle).toEqual(['T3', 'T1', 'T2']);
    expect(e.message).toMatch(/T3 -> T1 -> T2 -> T3/);
  });

  it('a lock timeout rejects with LockTimeoutError and lets later waiters through', async () => {
    vi.useFakeTimers();
    const lm = new LockManager();
    await lm.acquire('R1', 'doc', 'S');
    const w = lm.acquire('W', 'doc', 'X', { timeoutMs: 100 }).catch((e) => e);
    const r2 = track(lm.acquire('R2', 'doc', 'S'));
    await vi.advanceTimersByTimeAsync(99);
    expect(r2.settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const err = (await w) as LockTimeoutError;
    expect(err).toBeInstanceOf(LockTimeoutError);
    expect(err.resource).toBe('doc');
    expect(r2.ok).toBe(true); // the writer left the queue, so the reader can share
    expect(lm.holders('doc')).toEqual(['R1', 'R2']);
  });

  it('a granted lock cancels its timeout', async () => {
    vi.useFakeTimers();
    const lm = new LockManager();
    await lm.acquire('T1', 'A');
    const t2 = track(lm.acquire('T2', 'A', 'X', { timeoutMs: 100 }));
    lm.release('T1', 'A');
    await vi.advanceTimersByTimeAsync(500);
    expect(t2.ok).toBe(true);
    expect(lm.holders('A')).toEqual(['T2']);
  });
});
