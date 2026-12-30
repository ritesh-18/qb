import { describe, it, expect, vi, afterEach } from 'vitest';
import { BoundedBuffer, BufferClosedError, AbortedError } from '../src/index';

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

// Yields to other tasks a random (seeded) number of times, to shuffle the interleaving.
async function jitter(rnd: () => number) {
  for (let i = Math.floor(rnd() * 4); i > 0; i--) await Promise.resolve();
}

afterEach(() => {
  vi.useRealTimers();
});

describe('L1 · put and take that wait', () => {
  it('passes items through in FIFO order', async () => {
    const b = new BoundedBuffer<number>(3);
    await b.put(1);
    await b.put(2);
    expect(b.size).toBe(2);
    expect(await b.take()).toBe(1);
    expect(await b.take()).toBe(2);
    expect(b.size).toBe(0);
  });

  it('put waits while the buffer is full', async () => {
    const b = new BoundedBuffer<string>(1);
    await b.put('a');
    const p = track(b.put('b'));
    await flush();
    expect(p.settled).toBe(false);
    expect(await b.take()).toBe('a');
    await flush();
    expect(p.settled).toBe(true);
    expect(b.size).toBe(1);
    expect(await b.take()).toBe('b');
  });

  it('take waits while the buffer is empty', async () => {
    const b = new BoundedBuffer<string>(2);
    const t = track(b.take());
    await flush();
    expect(t.settled).toBe(false);
    await b.put('x');
    await flush();
    expect(t.value).toBe('x');
    expect(b.size).toBe(0); // handed straight to the waiting consumer
  });

  it('waiting producers and consumers are served in FIFO order', async () => {
    const b = new BoundedBuffer<number>(1);
    await b.put(0);
    void b.put(1);
    void b.put(2);
    expect([await b.take(), await b.take(), await b.take()]).toEqual([0, 1, 2]);
    const t1 = b.take();
    const t2 = b.take();
    await b.put(10);
    await b.put(20);
    expect([await t1, await t2]).toEqual([10, 20]);
  });

  it('rejects an invalid capacity', () => {
    expect(() => new BoundedBuffer(0)).toThrow(RangeError);
    expect(() => new BoundedBuffer(1.5)).toThrow(RangeError);
  });
});

describe('L2 · many producers and consumers, close with drain', () => {
  it('no item is lost or duplicated with 3 producers and 4 consumers (seeded interleaving)', async () => {
    const b = new BoundedBuffer<number>(2);
    const rnd = seeded(123);
    const producer = async (id: number) => {
      for (let i = 0; i < 50; i++) {
        await jitter(rnd);
        await b.put(id * 1000 + i);
      }
    };
    const got: number[] = [];
    const consumer = async () => {
      for await (const v of b) {
        got.push(v);
        await jitter(rnd);
      }
    };
    const consumers = [consumer(), consumer(), consumer(), consumer()];
    await Promise.all([producer(1), producer(2), producer(3)]);
    b.close();
    await Promise.all(consumers);
    const expected = [1, 2, 3].flatMap((id) => Array.from({ length: 50 }, (_, i) => id * 1000 + i));
    expect(got.length).toBe(150);
    expect([...got].sort((x, y) => x - y)).toEqual(expected);
  });

  it('each producer\'s items arrive in the order it sent them', async () => {
    const b = new BoundedBuffer<string>(1);
    const p = (async () => {
      for (const s of ['a1', 'a2', 'a3']) await b.put(s);
      b.close();
    })();
    const got: string[] = [];
    for await (const v of b) got.push(v);
    await p;
    expect(got).toEqual(['a1', 'a2', 'a3']);
  });

  it('after close, buffered items can still be taken, then take rejects', async () => {
    const b = new BoundedBuffer<number>(3);
    await b.put(1);
    await b.put(2);
    b.close();
    expect(b.closed).toBe(true);
    await expect(b.put(3)).rejects.toBeInstanceOf(BufferClosedError);
    expect(await b.take()).toBe(1);
    expect(await b.take()).toBe(2);
    await expect(b.take()).rejects.toBeInstanceOf(BufferClosedError);
  });

  it('close rejects waiting consumers and waiting producers', async () => {
    const b = new BoundedBuffer<number>(1);
    const taker = b.take().catch((e) => e);
    b.close();
    expect(await taker).toBeInstanceOf(BufferClosedError);

    const b2 = new BoundedBuffer<number>(1);
    await b2.put(1);
    const blocked = b2.put(2).catch((e) => e);
    b2.close();
    expect(await blocked).toBeInstanceOf(BufferClosedError);
    expect(await b2.take()).toBe(1); // the accepted item is not lost
    await expect(b2.take()).rejects.toBeInstanceOf(BufferClosedError);
  });

  it('close is idempotent', async () => {
    const b = new BoundedBuffer<number>(1);
    b.close();
    b.close();
    await expect(b.take()).rejects.toBeInstanceOf(BufferClosedError);
  });
});

describe('L3 · backpressure stats, abort, priority', () => {
  it('stats show how often producers and consumers had to wait', async () => {
    const b = new BoundedBuffer<number>(2);
    await b.put(1);
    await b.put(2);
    const blocked = b.put(3);
    expect(b.stats()).toMatchObject({ puts: 2, blockedPuts: 1, pendingPuts: 1, highWaterMark: 2 });
    await b.take();
    await blocked;
    await b.take();
    await b.take();
    const t = b.take();
    expect(b.stats()).toEqual({
      puts: 3,
      takes: 3,
      blockedPuts: 1,
      blockedTakes: 1,
      highWaterMark: 2,
      pendingPuts: 0,
      pendingTakes: 1,
    });
    await b.put(4);
    expect(await t).toBe(4);
    expect(b.stats()).toMatchObject({ puts: 4, takes: 4, pendingTakes: 0 });
  });

  it('an aborted put rejects and its item never enters the buffer', async () => {
    vi.useFakeTimers();
    const b = new BoundedBuffer<string>(1);
    await b.put('kept');
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 100); // a put timeout of 100 ms
    const p = b.put('dropped', { signal: ctrl.signal }).catch((e) => e);
    await vi.advanceTimersByTimeAsync(100);
    expect(await p).toBeInstanceOf(AbortedError);
    expect(b.stats().pendingPuts).toBe(0);
    expect(await b.take()).toBe('kept');
    const next = track(b.take());
    await flush();
    expect(next.settled).toBe(false); // 'dropped' is not there
  });

  it('an aborted take does not consume an item', async () => {
    const b = new BoundedBuffer<number>(1);
    const ctrl = new AbortController();
    const t1 = b.take({ signal: ctrl.signal }).catch((e) => e);
    const t2 = b.take();
    ctrl.abort();
    expect(await t1).toBeInstanceOf(AbortedError);
    await b.put(42);
    expect(await t2).toBe(42);
  });

  it('an already-aborted signal fails fast without side effects', async () => {
    const b = new BoundedBuffer<number>(2);
    await expect(b.put(1, { signal: AbortSignal.abort() })).rejects.toBeInstanceOf(AbortedError);
    expect(b.size).toBe(0);
    await b.put(2);
    await expect(b.take({ signal: AbortSignal.abort() })).rejects.toBeInstanceOf(AbortedError);
    expect(b.size).toBe(1);
  });

  it('takes higher-priority items first, FIFO among equal priorities', async () => {
    const b = new BoundedBuffer<string>(5);
    await b.put('low-1');
    await b.put('high-1', { priority: 10 });
    await b.put('mid', { priority: 5 });
    await b.put('high-2', { priority: 10 });
    await b.put('low-2');
    const out: string[] = [];
    for (let i = 0; i < 5; i++) out.push(await b.take());
    expect(out).toEqual(['high-1', 'high-2', 'mid', 'low-1', 'low-2']);
  });

  it('priority applies to buffered items; a waiting producer enters when a slot opens', async () => {
    const b = new BoundedBuffer<string>(2);
    await b.put('a');
    await b.put('b');
    const urgent = b.put('urgent', { priority: 9 });
    expect(await b.take()).toBe('a'); // 'urgent' was still waiting outside
    await urgent;
    expect(await b.take()).toBe('urgent');
    expect(await b.take()).toBe('b');
  });
});
