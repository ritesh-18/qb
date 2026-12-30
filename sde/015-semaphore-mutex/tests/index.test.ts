import { describe, it, expect, vi, afterEach } from 'vitest';
import { Semaphore, Mutex, RWLock, TimeoutError } from '../src/index';

/** Lets pending promise callbacks run. */
async function flush() {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

afterEach(() => {
  vi.useRealTimers();
});

describe('L1 · Semaphore with a FIFO waiting queue', () => {
  it('hands out permits until none are left', async () => {
    const s = new Semaphore(2);
    await s.acquire();
    await s.acquire();
    expect(s.available).toBe(0);
    let third = false;
    void s.acquire().then(() => {
      third = true;
    });
    await flush();
    expect(third).toBe(false);
    expect(s.waiting).toBe(1);
  });

  it('release wakes the next waiter', async () => {
    const s = new Semaphore(1);
    await s.acquire();
    let got = false;
    const p = s.acquire().then(() => {
      got = true;
    });
    s.release();
    await p;
    expect(got).toBe(true);
    expect(s.available).toBe(0); // the permit went to the waiter
    expect(s.waiting).toBe(0);
  });

  it('wakes waiters in FIFO order', async () => {
    const s = new Semaphore(1);
    await s.acquire();
    const order: number[] = [];
    const ps = [1, 2, 3].map((n) => s.acquire().then(() => order.push(n)));
    s.release();
    await flush();
    s.release();
    await flush();
    s.release();
    await Promise.all(ps);
    expect(order).toEqual([1, 2, 3]);
  });

  it('throws when released more times than acquired', async () => {
    const s = new Semaphore(1);
    await s.acquire();
    s.release();
    expect(() => s.release()).toThrow(/release/);
  });

  it('rejects invalid permit counts', () => {
    expect(() => new Semaphore(0)).toThrow(RangeError);
    expect(() => new Semaphore(1.5)).toThrow(RangeError);
  });
});

describe('L2 · Mutex, tryAcquire and timeouts', () => {
  it('runExclusive never lets two critical sections overlap', async () => {
    const m = new Mutex();
    let inside = 0;
    let maxInside = 0;
    const log: string[] = [];
    const job = (id: string) =>
      m.runExclusive(async () => {
        inside++;
        maxInside = Math.max(maxInside, inside);
        log.push(`start ${id}`);
        await flush();
        log.push(`end ${id}`);
        inside--;
        return id;
      });
    const results = await Promise.all([job('a'), job('b'), job('c')]);
    expect(results).toEqual(['a', 'b', 'c']);
    expect(maxInside).toBe(1);
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b', 'start c', 'end c']);
  });

  it('runExclusive releases the lock even when fn throws', async () => {
    const m = new Mutex();
    await expect(
      m.runExclusive(() => {
        throw new SyntaxError('bad');
      }),
    ).rejects.toThrow(SyntaxError);
    expect(m.isLocked).toBe(false);
    await expect(m.runExclusive(() => 42)).resolves.toBe(42);
  });

  it('the release function from lock() is safe to call twice', async () => {
    const m = new Mutex();
    const release = await m.lock();
    expect(m.isLocked).toBe(true);
    release();
    release();
    expect(m.isLocked).toBe(false);
    const again = await m.lock();
    expect(m.isLocked).toBe(true);
    again();
  });

  it('tryAcquire succeeds only when a permit is free and nobody is waiting', async () => {
    const s = new Semaphore(1);
    expect(s.tryAcquire()).toBe(true);
    expect(s.tryAcquire()).toBe(false);
    s.release();
    expect(s.available).toBe(1);
  });

  it('acquire with timeoutMs rejects with TimeoutError and leaves the queue', async () => {
    vi.useFakeTimers();
    const s = new Semaphore(1);
    await s.acquire();
    const p = s.acquire({ timeoutMs: 100 });
    const check = expect(p).rejects.toThrow(TimeoutError);
    expect(s.waiting).toBe(1);
    await vi.advanceTimersByTimeAsync(100);
    await check;
    expect(s.waiting).toBe(0);
    s.release();
    expect(s.available).toBe(1); // the timed-out waiter did not swallow the permit
  });

  it('a waiter that gets the permit in time is not rejected later', async () => {
    vi.useFakeTimers();
    const m = new Mutex();
    const release = await m.lock();
    const p = m.lock({ timeoutMs: 100 });
    await vi.advanceTimersByTimeAsync(50);
    release();
    const release2 = await p;
    await vi.advanceTimersByTimeAsync(100);
    expect(m.isLocked).toBe(true);
    release2();
  });
});

describe('L3 · read-write lock with writer preference', () => {
  it('allows many readers at once', async () => {
    const rw = new RWLock();
    const r1 = await rw.acquireRead();
    const r2 = await rw.acquireRead();
    expect(rw.readers).toBe(2);
    r1();
    r2();
    expect(rw.readers).toBe(0);
  });

  it('a writer waits for readers, and excludes everyone while writing', async () => {
    const rw = new RWLock();
    const r1 = await rw.acquireRead();
    let wrote = false;
    const w = rw.acquireWrite().then((release) => {
      wrote = true;
      return release;
    });
    await flush();
    expect(wrote).toBe(false);
    r1();
    const releaseW = await w;
    expect(rw.writing).toBe(true);
    let read = false;
    const r = rw.acquireRead().then((release) => {
      read = true;
      return release;
    });
    await flush();
    expect(read).toBe(false);
    releaseW();
    (await r)();
    expect(read).toBe(true);
  });

  it('a new reader does not overtake a waiting writer', async () => {
    const rw = new RWLock();
    const order: string[] = [];
    const r1 = await rw.acquireRead();
    const w = rw.acquireWrite().then((rel) => {
      order.push('writer');
      return rel;
    });
    const r2 = rw.acquireRead().then((rel) => {
      order.push('late reader');
      return rel;
    });
    await flush();
    expect(order).toEqual([]); // r2 is queued behind the writer even though only readers hold the lock
    r1();
    (await w)();
    (await r2)();
    expect(order).toEqual(['writer', 'late reader']);
  });

  it('a constant stream of readers cannot starve a writer', async () => {
    const rw = new RWLock();
    let writerDone = false;
    let readsAfterWriterQueued = 0;
    // Each reader holds the lock briefly and overlaps with the next one.
    const readers: Promise<void>[] = [];
    for (let i = 0; i < 20; i++) {
      readers.push(
        rw.runRead(async () => {
          if (i > 5 && !writerDone) readsAfterWriterQueued++; // overtook the writer
          await flush();
        }),
      );
      if (i === 5) {
        readers.push(
          rw.runWrite(() => {
            writerDone = true;
          }),
        );
      }
    }
    await Promise.all(readers);
    expect(writerDone).toBe(true);
    expect(readsAfterWriterQueued).toBe(0); // readers 6..19 all waited for the writer
  });

  it('runWrite releases on error so readers can continue', async () => {
    const rw = new RWLock();
    await expect(
      rw.runWrite(() => {
        throw new RangeError('oops');
      }),
    ).rejects.toThrow(RangeError);
    expect(rw.writing).toBe(false);
    await expect(rw.runRead(() => 'ok')).resolves.toBe('ok');
  });
});
