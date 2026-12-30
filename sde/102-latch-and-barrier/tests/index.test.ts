import { describe, it, expect, vi, afterEach } from 'vitest';
import { CountDownLatch, CyclicBarrier, BrokenBarrierError } from '../src/index';

async function flush() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

function track<T>(p: Promise<T>) {
  const state: { settled: boolean; value?: T; error?: unknown } = { settled: false };
  p.then(
    (v) => { state.settled = true; state.value = v; },
    (e) => { state.settled = true; state.error = e; },
  );
  return state;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('L1 · CountDownLatch', () => {
  it('wait() resolves only after count reaches zero', async () => {
    const latch = new CountDownLatch(3);
    const w = track(latch.wait());
    latch.countDown();
    latch.countDown();
    await flush();
    expect(w.settled).toBe(false);
    expect(latch.getCount()).toBe(1);
    latch.countDown();
    await flush();
    expect(w.value).toBe(true);
  });

  it('releases every waiter at once', async () => {
    const latch = new CountDownLatch(1);
    const ws = [track(latch.wait()), track(latch.wait()), track(latch.wait())];
    latch.countDown();
    await flush();
    expect(ws.every((w) => w.value === true)).toBe(true);
  });

  it('a latch at zero resolves immediately and never goes negative', async () => {
    const latch = new CountDownLatch(0);
    expect(await latch.wait()).toBe(true);
    latch.countDown();
    expect(latch.getCount()).toBe(0);
  });

  it('is one-shot: waiting after it opened resolves immediately', async () => {
    const latch = new CountDownLatch(2);
    latch.countDown();
    latch.countDown();
    expect(await latch.wait()).toBe(true);
  });

  it('rejects an invalid count', () => {
    expect(() => new CountDownLatch(-1)).toThrow(RangeError);
    expect(() => new CountDownLatch(2.5)).toThrow(RangeError);
  });

  it('works as a "wait for N workers to start" gate', async () => {
    const ready = new CountDownLatch(3);
    const log: string[] = [];
    const workers = [1, 2, 3].map(async (id) => {
      log.push(`start ${id}`);
      ready.countDown();
    });
    await ready.wait();
    log.push('all started');
    await Promise.all(workers);
    expect(log).toEqual(['start 1', 'start 2', 'start 3', 'all started']);
  });
});

describe('L2 · CyclicBarrier', () => {
  it('releases all parties when the last one arrives, with Java-style arrival indexes', async () => {
    const b = new CyclicBarrier(3);
    const p1 = track(b.arrive());
    const p2 = track(b.arrive());
    await flush();
    expect(p1.settled).toBe(false);
    expect(b.getNumberWaiting()).toBe(2);
    const last = await b.arrive();
    await flush();
    expect([p1.value, p2.value, last]).toEqual([2, 1, 0]);
    expect(b.getNumberWaiting()).toBe(0);
  });

  it('runs the barrier action once per trip, before anyone is released', async () => {
    const log: string[] = [];
    const b = new CyclicBarrier(2, () => log.push('action'));
    const first = b.arrive().then(() => log.push('released first'));
    log.push('second arrives');
    await b.arrive();
    log.push('released second');
    await first;
    expect(log.slice(0, 2)).toEqual(['second arrives', 'action']);
    expect(log.slice(2).sort()).toEqual(['released first', 'released second']);
    expect(log.filter((e) => e === 'action')).toHaveLength(1);
  });

  it('is reusable across generations', async () => {
    let trips = 0;
    const b = new CyclicBarrier(2, () => trips++);
    for (let round = 0; round < 3; round++) {
      await Promise.all([b.arrive(), b.arrive()]);
    }
    expect(trips).toBe(3);
    expect(b.getTripCount()).toBe(3);
  });

  it('keeps workers in lock-step phases', async () => {
    const b = new CyclicBarrier(3);
    const log: string[] = [];
    const worker = async (id: number) => {
      for (let phase = 1; phase <= 2; phase++) {
        log.push(`p${phase}-w${id}`);
        await b.arrive();
      }
    };
    await Promise.all([worker(1), worker(2), worker(3)]);
    const lastPhase1 = Math.max(...log.map((e, i) => (e.startsWith('p1') ? i : -1)));
    const firstPhase2 = log.findIndex((e) => e.startsWith('p2'));
    expect(lastPhase1).toBeLessThan(firstPhase2);
  });

  it('a barrier of 1 party trips on every arrive', async () => {
    const action = vi.fn();
    const b = new CyclicBarrier(1, action);
    expect(await b.arrive()).toBe(0);
    expect(await b.arrive()).toBe(0);
    expect(action).toHaveBeenCalledTimes(2);
    expect(() => new CyclicBarrier(0)).toThrow(RangeError);
  });
});

describe('L3 · broken barriers, timeouts, abort and reset', () => {
  it('a timeout breaks the barrier and rejects every waiter', async () => {
    vi.useFakeTimers();
    const b = new CyclicBarrier(3);
    const a = b.arrive({ timeoutMs: 100 }).catch((e) => e);
    const c = b.arrive().catch((e) => e);
    await vi.advanceTimersByTimeAsync(100);
    const [ea, ec] = await Promise.all([a, c]);
    expect(ea).toBeInstanceOf(BrokenBarrierError);
    expect(ec).toBeInstanceOf(BrokenBarrierError);
    expect((ea as BrokenBarrierError).reason).toBe('timeout');
    expect(b.isBroken()).toBe(true);
  });

  it('arrivals at a broken barrier reject immediately until reset()', async () => {
    vi.useFakeTimers();
    const b = new CyclicBarrier(2);
    const a = b.arrive({ timeoutMs: 10 }).catch((e) => e);
    await vi.advanceTimersByTimeAsync(10);
    await a;
    await expect(b.arrive()).rejects.toBeInstanceOf(BrokenBarrierError);
    b.reset();
    expect(b.isBroken()).toBe(false);
    await expect(Promise.all([b.arrive(), b.arrive()])).resolves.toEqual([1, 0]);
  });

  it('a timer from a finished generation does not break the next one', async () => {
    vi.useFakeTimers();
    const b = new CyclicBarrier(2);
    await Promise.all([b.arrive({ timeoutMs: 50 }), b.arrive()]);
    const next = track(b.arrive());
    await vi.advanceTimersByTimeAsync(100);
    expect(next.settled).toBe(false);
    expect(b.isBroken()).toBe(false);
    await b.arrive();
  });

  it('an AbortSignal breaks the barrier, and an already-aborted signal fails fast', async () => {
    const b = new CyclicBarrier(3);
    const ctrl = new AbortController();
    const a = b.arrive({ signal: ctrl.signal }).catch((e) => e);
    const c = b.arrive().catch((e) => e);
    ctrl.abort();
    expect(((await a) as BrokenBarrierError).reason).toBe('abort');
    expect(((await c) as BrokenBarrierError).reason).toBe('abort');

    const b2 = new CyclicBarrier(2);
    await expect(b2.arrive({ signal: AbortSignal.abort() })).rejects.toBeInstanceOf(BrokenBarrierError);
    expect(b2.isBroken()).toBe(true);
  });

  it('a throwing barrier action breaks the barrier for everyone, including the last arriver', async () => {
    const boom = new Error('boom');
    const b = new CyclicBarrier(2, () => {
      throw boom;
    });
    const first = b.arrive().catch((e) => e);
    const last = await b.arrive().catch((e) => e);
    const e1 = (await first) as BrokenBarrierError;
    expect(e1).toBeInstanceOf(BrokenBarrierError);
    expect(e1.reason).toBe('action');
    expect(e1.cause).toBe(boom);
    expect(last).toBeInstanceOf(BrokenBarrierError);
  });

  it('reset() rejects current waiters with reason "reset" and starts fresh', async () => {
    const b = new CyclicBarrier(3);
    const a = b.arrive().catch((e) => e);
    b.reset();
    expect(((await a) as BrokenBarrierError).reason).toBe('reset');
    expect(b.isBroken()).toBe(false);
    expect(b.getNumberWaiting()).toBe(0);
  });

  it('latch wait with timeoutMs resolves false if the count does not reach zero in time', async () => {
    vi.useFakeTimers();
    const latch = new CountDownLatch(2);
    const slow = track(latch.wait({ timeoutMs: 100 }));
    await vi.advanceTimersByTimeAsync(100);
    expect(slow.value).toBe(false);
    const fast = track(latch.wait({ timeoutMs: 100 }));
    latch.countDown();
    latch.countDown();
    await flush();
    expect(fast.value).toBe(true);
  });
});
