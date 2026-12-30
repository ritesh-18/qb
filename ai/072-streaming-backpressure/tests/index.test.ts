import { describe, it, expect, vi } from 'vitest';
import { StreamBuffer, CancelledError } from '../src/index';

/** Let pending promise callbacks run. */
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

async function collect<T>(it: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const x of it) out.push(x);
  return out;
}

describe('L1 · async iterator from a producer', () => {
  it('yields pushed items in order, then ends', async () => {
    const s = new StreamBuffer<string>();
    await s.push('Hel');
    await s.push('lo');
    s.end();
    expect(await collect(s)).toEqual(['Hel', 'lo']);
  });

  it('a waiting consumer receives items pushed later', async () => {
    const s = new StreamBuffer<number>();
    const got = collect(s);
    await flush();
    await s.push(1);
    await s.push(2);
    s.end();
    expect(await got).toEqual([1, 2]);
  });

  it('fromProducer runs the producer and ends when it resolves', async () => {
    const s = StreamBuffer.fromProducer<string>(async (push) => {
      for (const tok of ['The', ' sky', ' is', ' blue']) await push(tok);
    });
    expect((await collect(s)).join('')).toBe('The sky is blue');
    expect(s.state).toBe('ended');
  });

  it('an empty stream ends immediately', async () => {
    const s = new StreamBuffer<number>();
    s.end();
    expect(await collect(s)).toEqual([]);
  });

  it('push after end rejects', async () => {
    const s = new StreamBuffer<number>();
    s.end();
    await expect(s.push(1)).rejects.toThrow(/ended/);
  });

  it('allows only one consumer', () => {
    const s = new StreamBuffer<number>();
    s[Symbol.asyncIterator]();
    expect(() => s[Symbol.asyncIterator]()).toThrow(/consumer/);
  });
});

describe('L2 · bounded buffer, pause and resume', () => {
  it('push waits when the buffer is full and resumes after a pull', async () => {
    const s = new StreamBuffer<string>({ highWaterMark: 2 });
    await s.push('a');
    await s.push('b');
    let third = false;
    s.push('c').then(() => (third = true));
    await flush();
    expect(third).toBe(false);
    expect(s.paused).toBe(true);
    expect(s.stats().buffered).toBe(2);

    const it = s[Symbol.asyncIterator]();
    expect(await it.next()).toEqual({ value: 'a', done: false });
    await flush();
    expect(third).toBe(true);
    expect(s.paused).toBe(false);
  });

  it('never holds more than highWaterMark items, and keeps order', async () => {
    let maxBuffered = 0;
    const s = StreamBuffer.fromProducer<number>(
      async (push) => {
        for (let i = 0; i < 50; i++) await push(i);
      },
      { highWaterMark: 3 },
    );
    const out: number[] = [];
    for await (const x of s) {
      maxBuffered = Math.max(maxBuffered, s.stats().buffered);
      out.push(x);
      await flush(); // slow consumer
    }
    expect(out).toEqual(Array.from({ length: 50 }, (_, i) => i));
    expect(maxBuffered).toBeLessThanOrEqual(3);
    expect(s.stats().pauses).toBeGreaterThan(0);
  });

  it('a fast consumer never pauses the producer', async () => {
    const s = StreamBuffer.fromProducer<number>(
      async (push) => {
        for (let i = 0; i < 20; i++) {
          await push(i);
          await flush(); // slow producer
        }
      },
      { highWaterMark: 1 },
    );
    expect((await collect(s)).length).toBe(20);
    expect(s.stats()).toMatchObject({ pushed: 20, pulled: 20, pauses: 0 });
  });

  it('waiting pushes are still delivered after end()', async () => {
    const s = new StreamBuffer<number>({ highWaterMark: 1 });
    await s.push(1);
    const p = s.push(2);
    s.end();
    expect(await collect(s)).toEqual([1, 2]);
    await expect(p).resolves.toBeUndefined();
  });

  it('rejects a bad highWaterMark', () => {
    expect(() => new StreamBuffer({ highWaterMark: 0 })).toThrow(RangeError);
    expect(() => new StreamBuffer({ highWaterMark: 1.5 })).toThrow(RangeError);
  });
});

describe('L3 · cancellation and errors mid-stream', () => {
  it('breaking out of for-await cancels and aborts the producer signal', async () => {
    const onCancel = vi.fn();
    let producerSawAbort = false;
    const s = StreamBuffer.fromProducer<number>(
      async (push, signal) => {
        signal.addEventListener('abort', () => (producerSawAbort = true));
        for (let i = 0; ; i++) await push(i);
      },
      { highWaterMark: 2, onCancel },
    );
    const out: number[] = [];
    for await (const x of s) {
      out.push(x);
      if (out.length === 3) break;
    }
    await flush();
    expect(out).toEqual([0, 1, 2]);
    expect(s.state).toBe('cancelled');
    expect(producerSawAbort).toBe(true);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('a waiting push rejects with CancelledError on cancel', async () => {
    const s = new StreamBuffer<number>({ highWaterMark: 1 });
    await s.push(1);
    const p = s.push(2);
    s.cancel('user closed tab');
    await expect(p).rejects.toThrow(CancelledError);
    await expect(s.push(3)).rejects.toBeInstanceOf(CancelledError);
    expect(s.stats().buffered).toBe(0);
  });

  it('cancel wakes a waiting consumer with done', async () => {
    const s = new StreamBuffer<number>();
    const it = s[Symbol.asyncIterator]();
    const pending = it.next();
    s.cancel();
    expect(await pending).toEqual({ value: undefined, done: true });
  });

  it('a producer error is delivered after the buffered items', async () => {
    const s = StreamBuffer.fromProducer<string>(async (push) => {
      await push('partial');
      await push(' answer');
      throw new Error('upstream 502');
    });
    const out: string[] = [];
    await expect(
      (async () => {
        for await (const x of s) out.push(x);
      })(),
    ).rejects.toThrow(/upstream 502/);
    expect(out).toEqual(['partial', ' answer']);
    expect(s.state).toBe('failed');
  });

  it('cancelling a finished stream does not call onCancel', async () => {
    const onCancel = vi.fn();
    const s = new StreamBuffer<number>({ onCancel });
    s.end();
    s.cancel();
    expect(onCancel).not.toHaveBeenCalled();
    expect(s.state).toBe('cancelled');
  });
});
