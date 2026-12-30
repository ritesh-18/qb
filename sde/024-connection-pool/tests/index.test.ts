import { describe, it, expect, vi, afterEach } from 'vitest';
import { Pool, PoolTimeoutError, PoolClosedError } from '../src/index';

interface Conn {
  id: number;
}

function factory() {
  let next = 1;
  return {
    create: vi.fn(async (): Promise<Conn> => ({ id: next++ })),
    destroy: vi.fn(async (_c: Conn) => {}),
  };
}

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  vi.useRealTimers();
});

describe('L1 · acquire, release, waiting queue', () => {
  it('creates connections lazily up to max', async () => {
    const f = factory();
    const pool = new Pool<Conn>({ create: f.create, max: 2 });
    expect(pool.stats).toEqual({ size: 0, idle: 0, borrowed: 0, pending: 0 });
    const a = await pool.acquire();
    const b = await pool.acquire();
    expect(a).not.toBe(b);
    expect(f.create).toHaveBeenCalledTimes(2);
    expect(pool.stats).toEqual({ size: 2, idle: 0, borrowed: 2, pending: 0 });
  });

  it('reuses a released connection instead of creating a new one', async () => {
    const f = factory();
    const pool = new Pool<Conn>({ create: f.create, max: 5 });
    const a = await pool.acquire();
    pool.release(a);
    expect(pool.stats).toMatchObject({ size: 1, idle: 1, borrowed: 0 });
    expect(await pool.acquire()).toBe(a);
    expect(f.create).toHaveBeenCalledTimes(1);
  });

  it('queues callers when full and serves them in FIFO order', async () => {
    const f = factory();
    const pool = new Pool<Conn>({ create: f.create, max: 1 });
    const a = await pool.acquire();
    const order: string[] = [];
    const p1 = pool.acquire().then((c) => { order.push('first'); return c; });
    const p2 = pool.acquire().then((c) => { order.push('second'); return c; });
    await flush();
    expect(pool.stats.pending).toBe(2);
    expect(order).toEqual([]);
    pool.release(a);
    const c1 = await p1;
    expect(c1).toBe(a);
    pool.release(c1);
    expect(await p2).toBe(a);
    expect(order).toEqual(['first', 'second']);
    expect(f.create).toHaveBeenCalledTimes(1);
  });

  it('throws when releasing something that is not borrowed', async () => {
    const f = factory();
    const pool = new Pool<Conn>({ create: f.create, max: 1 });
    const a = await pool.acquire();
    expect(() => pool.release({ id: 99 })).toThrow(/not borrowed/);
    pool.release(a);
    expect(() => pool.release(a)).toThrow(/not borrowed/);
  });

  it('a failed create rejects that acquire and frees the slot', async () => {
    let fail = true;
    const pool = new Pool<Conn>({
      create: async () => {
        if (fail) throw new Error('connection refused');
        return { id: 1 };
      },
      max: 1,
    });
    await expect(pool.acquire()).rejects.toThrow(/connection refused/);
    expect(pool.stats.size).toBe(0);
    fail = false;
    expect(await pool.acquire()).toEqual({ id: 1 });
  });

  it('rejects an invalid max', () => {
    expect(() => new Pool<Conn>({ create: factory().create, max: 0 })).toThrow(RangeError);
  });
});

describe('L2 · acquire timeout, validation, idle eviction', () => {
  it('rejects with PoolTimeoutError when nothing frees up in time', async () => {
    vi.useFakeTimers();
    const f = factory();
    const pool = new Pool<Conn>({ create: f.create, max: 1, acquireTimeoutMs: 100 });
    const a = await pool.acquire();
    const p = pool.acquire();
    const check = expect(p).rejects.toThrow(PoolTimeoutError);
    await vi.advanceTimersByTimeAsync(100);
    await check;
    expect(pool.stats.pending).toBe(0);
    pool.release(a); // nobody waiting now, so it goes back to idle
    expect(pool.stats).toMatchObject({ idle: 1, borrowed: 0 });
  });

  it('does not time out once the caller has been served', async () => {
    vi.useFakeTimers();
    const f = factory();
    const pool = new Pool<Conn>({ create: f.create, max: 1, acquireTimeoutMs: 100 });
    const a = await pool.acquire();
    const p = pool.acquire();
    await vi.advanceTimersByTimeAsync(50);
    pool.release(a);
    expect(await p).toBe(a);
    await vi.advanceTimersByTimeAsync(500);
    expect(pool.stats).toMatchObject({ borrowed: 1, pending: 0 });
  });

  it('validates idle connections on borrow and replaces broken ones', async () => {
    const f = factory();
    const broken = new Set<number>();
    const pool = new Pool<Conn>({
      create: f.create,
      destroy: f.destroy,
      max: 2,
      validate: (c) => !broken.has(c.id),
    });
    const a = await pool.acquire();
    pool.release(a);
    broken.add(a.id);
    const b = await pool.acquire();
    expect(b).not.toBe(a);
    expect(f.destroy).toHaveBeenCalledWith(a);
    expect(f.create).toHaveBeenCalledTimes(2);
    expect(pool.stats.size).toBe(1);
  });

  it('evicts only connections idle for at least idleTimeoutMs', async () => {
    const clock = fakeClock();
    const f = factory();
    const pool = new Pool<Conn>({ create: f.create, destroy: f.destroy, max: 3, idleTimeoutMs: 1000, now: clock.now });
    const a = await pool.acquire();
    const b = await pool.acquire();
    pool.release(a); // idle since t=0
    clock.advance(600);
    pool.release(b); // idle since t=600
    clock.advance(400); // a: 1000 ms idle, b: 400 ms idle
    expect(await pool.evictIdle()).toBe(1);
    expect(f.destroy).toHaveBeenCalledWith(a);
    expect(f.destroy).not.toHaveBeenCalledWith(b);
    expect(pool.stats).toMatchObject({ size: 1, idle: 1 });
  });

  it('evictIdle never touches borrowed connections', async () => {
    const clock = fakeClock();
    const f = factory();
    const pool = new Pool<Conn>({ create: f.create, destroy: f.destroy, max: 2, idleTimeoutMs: 10, now: clock.now });
    await pool.acquire();
    clock.advance(10_000);
    expect(await pool.evictIdle()).toBe(0);
    expect(pool.stats.borrowed).toBe(1);
  });
});

describe('L3 · min idle, drain, leak detection', () => {
  it('ensureMin pre-creates connections and evictIdle keeps at least min', async () => {
    const clock = fakeClock();
    const f = factory();
    const pool = new Pool<Conn>({ create: f.create, destroy: f.destroy, max: 5, min: 2, idleTimeoutMs: 100, now: clock.now });
    await pool.ensureMin();
    expect(pool.stats).toMatchObject({ size: 2, idle: 2 });
    const extra = await Promise.all([pool.acquire(), pool.acquire(), pool.acquire()]);
    extra.forEach((c) => pool.release(c));
    expect(pool.stats.size).toBe(3);
    clock.advance(1000);
    expect(await pool.evictIdle()).toBe(1);
    expect(pool.stats.size).toBe(2);
  });

  it('rejects min greater than max', () => {
    expect(() => new Pool<Conn>({ create: factory().create, max: 2, min: 3 })).toThrow(RangeError);
  });

  it('drain fails waiters, refuses new acquires and waits for borrowed connections', async () => {
    const f = factory();
    const pool = new Pool<Conn>({ create: f.create, destroy: f.destroy, max: 2 });
    const a = await pool.acquire();
    const b = await pool.acquire();
    pool.release(b); // b is idle
    await pool.acquire(); // takes b again
    const waiting = pool.acquire();
    const waitingCheck = expect(waiting).rejects.toThrow(PoolClosedError);

    let drained = false;
    const d = pool.drain().then(() => { drained = true; });
    await waitingCheck;
    await expect(pool.acquire()).rejects.toThrow(PoolClosedError);
    await flush();
    expect(drained).toBe(false); // a and b are still borrowed

    pool.release(a);
    await flush();
    expect(drained).toBe(false);
    pool.release(b);
    await d;
    expect(drained).toBe(true);
    expect(f.destroy).toHaveBeenCalledTimes(2);
    expect(pool.stats).toEqual({ size: 0, idle: 0, borrowed: 0, pending: 0 });
  });

  it('drain destroys idle connections right away', async () => {
    const f = factory();
    const pool = new Pool<Conn>({ create: f.create, destroy: f.destroy, max: 2 });
    const a = await pool.acquire();
    pool.release(a);
    await pool.drain();
    expect(f.destroy).toHaveBeenCalledWith(a);
    expect(pool.stats.size).toBe(0);
  });

  it('reports connections held too long, calling onLeak once per borrow', async () => {
    const clock = fakeClock();
    const f = factory();
    const onLeak = vi.fn();
    const pool = new Pool<Conn>({ create: f.create, max: 2, leakDetectionMs: 5000, now: clock.now, onLeak });
    const a = await pool.acquire();
    clock.advance(2000);
    const b = await pool.acquire();
    clock.advance(3000); // a held 5000, b held 3000
    expect(pool.checkLeaks()).toEqual([{ conn: a, heldMs: 5000 }]);
    expect(onLeak).toHaveBeenCalledWith(a, 5000);
    clock.advance(1000);
    pool.checkLeaks();
    expect(onLeak).toHaveBeenCalledTimes(1);
    pool.release(a);
    expect(pool.checkLeaks()).toEqual([]);
    void b;
  });
});
