import { describe, it, expect, vi, afterEach } from 'vitest';
import { Channel, ChannelClosedError, select, after } from '../src/index';

// Lets every queued promise callback run. Deterministic: no timers involved.
async function flush() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

// Tracks whether a promise has settled, without waiting for it.
function track<T>(p: Promise<T>) {
  const state: { settled: boolean; value?: T; error?: unknown } = { settled: false };
  p.then(
    (v) => { state.settled = true; state.value = v; },
    (e) => { state.settled = true; state.error = e; },
  );
  return state;
}

// Small seeded random number generator (mulberry32).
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

afterEach(() => {
  vi.useRealTimers();
});

describe('L1 · unbuffered and buffered channels', () => {
  it('unbuffered send waits until a receiver takes the value', async () => {
    const ch = new Channel<string>();
    const sent = track(ch.send('hi'));
    await flush();
    expect(sent.settled).toBe(false);
    expect(await ch.receive()).toEqual({ value: 'hi', ok: true });
    await flush();
    expect(sent.settled).toBe(true);
  });

  it('a waiting receiver is served by the next send', async () => {
    const ch = new Channel<number>();
    const r = track(ch.receive());
    await flush();
    expect(r.settled).toBe(false);
    await ch.send(7);
    await flush();
    expect(r.value).toEqual({ value: 7, ok: true });
  });

  it('buffered send resolves immediately until the buffer is full', async () => {
    const ch = new Channel<number>(2);
    await ch.send(1);
    await ch.send(2);
    expect(ch.length).toBe(2);
    const third = track(ch.send(3));
    await flush();
    expect(third.settled).toBe(false);
    expect((await ch.receive()).value).toBe(1);
    await flush();
    expect(third.settled).toBe(true); // its value moved into the freed slot
    expect(ch.length).toBe(2);
    expect((await ch.receive()).value).toBe(2);
    expect((await ch.receive()).value).toBe(3);
  });

  it('blocked senders and receivers are served in FIFO order', async () => {
    const ch = new Channel<string>();
    ch.send('a');
    ch.send('b');
    ch.send('c');
    const got = [await ch.receive(), await ch.receive(), await ch.receive()].map((r) => r.value);
    expect(got).toEqual(['a', 'b', 'c']);

    const r1 = ch.receive();
    const r2 = ch.receive();
    await ch.send('x');
    await ch.send('y');
    expect((await r1).value).toBe('x');
    expect((await r2).value).toBe('y');
  });

  it('rejects an invalid capacity', () => {
    expect(() => new Channel(-1)).toThrow(RangeError);
    expect(() => new Channel(1.5)).toThrow(RangeError);
    expect(new Channel(0).capacity).toBe(0);
  });
});

describe('L2 · close and async iteration', () => {
  it('pending receivers get ok:false when the channel closes', async () => {
    const ch = new Channel<number>();
    const r1 = ch.receive();
    const r2 = ch.receive();
    ch.close();
    expect(await r1).toEqual({ value: undefined, ok: false });
    expect(await r2).toEqual({ value: undefined, ok: false });
    expect(ch.closed).toBe(true);
  });

  it('buffered values can still be received after close, then done', async () => {
    const ch = new Channel<number>(3);
    await ch.send(1);
    await ch.send(2);
    ch.close();
    expect(await ch.receive()).toEqual({ value: 1, ok: true });
    expect(await ch.receive()).toEqual({ value: 2, ok: true });
    expect(await ch.receive()).toEqual({ value: undefined, ok: false });
  });

  it('send after close, blocked senders at close, and double close all fail with ChannelClosedError', async () => {
    const ch = new Channel<number>();
    const blocked = ch.send(1).catch((e) => e);
    ch.close();
    expect(await blocked).toBeInstanceOf(ChannelClosedError);
    await expect(ch.send(2)).rejects.toBeInstanceOf(ChannelClosedError);
    expect(() => ch.close()).toThrow(ChannelClosedError);
  });

  it('for await drains the channel and stops at close', async () => {
    const ch = new Channel<number>(1);
    const producer = (async () => {
      for (let i = 1; i <= 5; i++) await ch.send(i);
      ch.close();
    })();
    const seen: number[] = [];
    for await (const v of ch) seen.push(v);
    await producer;
    expect(seen).toEqual([1, 2, 3, 4, 5]);
  });

  it('a pipeline of two stages passes every value exactly once', async () => {
    const nums = new Channel<number>();
    const squares = new Channel<number>(2);
    const stage = (async () => {
      for await (const n of nums) await squares.send(n * n);
      squares.close();
    })();
    (async () => {
      for (let i = 1; i <= 4; i++) await nums.send(i);
      nums.close();
    })();
    const out: number[] = [];
    for await (const s of squares) out.push(s);
    await stage;
    expect(out).toEqual([1, 4, 9, 16]);
  });
});

describe('L3 · select, default case and timeouts', () => {
  it('returns the ready case immediately', async () => {
    const a = new Channel<string>(1);
    const b = new Channel<string>(1);
    await b.send('from-b');
    expect(await select([{ recv: a }, { recv: b }])).toEqual({ index: 1, value: 'from-b', ok: true });
  });

  it('uses the injected rng to choose among several ready cases', async () => {
    const make = async () => {
      const a = new Channel<string>(1);
      const b = new Channel<string>(1);
      await a.send('a');
      await b.send('b');
      return [{ recv: a }, { recv: b }];
    };
    expect((await select(await make(), { rng: () => 0 })).index).toBe(0);
    expect((await select(await make(), { rng: () => 0.99 })).index).toBe(1);
  });

  it('is fair: with a seeded rng, two always-ready channels are picked about equally', async () => {
    const a = new Channel<number>(1);
    const b = new Channel<number>(1);
    const rng = seeded(42);
    const counts = [0, 0];
    for (let i = 0; i < 1000; i++) {
      if (a.length === 0) await a.send(i);
      if (b.length === 0) await b.send(i);
      const r = await select([{ recv: a }, { recv: b }], { rng });
      counts[r.index]!++;
    }
    expect(counts[0]).toBeGreaterThan(400);
    expect(counts[1]).toBeGreaterThan(400);
  });

  it('default case returns index -1 without blocking or consuming anything', async () => {
    const a = new Channel<number>();
    expect(await select([{ recv: a }], { default: true })).toEqual({ index: -1 });
    expect(await select([{ send: a, value: 1 }], { default: true })).toEqual({ index: -1 });
    expect(a.tryReceive()).toBeUndefined();
  });

  it('waits for the first channel to become ready, and leaves the others untouched', async () => {
    const a = new Channel<string>();
    const b = new Channel<string>();
    const sel = select([{ recv: a }, { recv: b }]);
    await a.send('first');
    expect(await sel).toEqual({ index: 0, value: 'first', ok: true });
    // The finished select must not still be listening on b.
    expect(b.trySend('late')).toBe(false);
  });

  it('a send case completes when a receiver arrives', async () => {
    const out = new Channel<string>();
    const other = new Channel<string>();
    const sel = select([{ recv: other }, { send: out, value: 'job' }]);
    expect(await out.receive()).toEqual({ value: 'job', ok: true });
    expect(await sel).toEqual({ index: 1 });
  });

  it('a send case on a closed channel rejects with ChannelClosedError', async () => {
    const ch = new Channel<number>();
    ch.close();
    await expect(select([{ send: ch, value: 1 }])).rejects.toBeInstanceOf(ChannelClosedError);
  });

  it('after() works as a timeout case', async () => {
    vi.useFakeTimers();
    const work = new Channel<string>();
    const timeout = after(100);
    const sel = track(select([{ recv: work }, { recv: timeout }]));
    await vi.advanceTimersByTimeAsync(99);
    expect(sel.settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(sel.value).toEqual({ index: 1, value: 100, ok: true });
    expect(work.trySend('too late')).toBe(false);
  });
});
