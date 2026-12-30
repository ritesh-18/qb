import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { map, filter, take, toArray, merge, tee, withTimeout, withAbort, TimeoutError, AbortError } from '../src/index';

async function* from<T>(items: T[]): AsyncGenerator<T> {
  for (const x of items) yield x;
}

/** A source that counts pulls and records whether it was closed. */
function tracked<T>(items: T[]) {
  const state = { pulls: 0, closed: false };
  let i = 0;
  const iterable: AsyncIterable<T> = {
    [Symbol.asyncIterator]: () => ({
      next: async () => {
        state.pulls++;
        return i < items.length ? { value: items[i++] as T, done: false } : { value: undefined, done: true };
      },
      return: async () => {
        state.closed = true;
        return { value: undefined, done: true };
      },
    }),
  };
  return { iterable, state };
}

/** Yields each [value, delayMs] after waiting delayMs (use with fake timers). */
async function* timed<T>(steps: Array<[T, number]>): AsyncGenerator<T> {
  for (const [value, delay] of steps) {
    await new Promise((r) => setTimeout(r, delay));
    yield value;
  }
}

/** A source whose next() hangs until closed. */
function hanging<T>() {
  const state = { closed: false };
  const iterable: AsyncIterable<T> = {
    [Symbol.asyncIterator]: () => ({
      next: () => new Promise<IteratorResult<T>>(() => {}),
      return: async () => {
        state.closed = true;
        return { value: undefined, done: true };
      },
    }),
  };
  return { iterable, state };
}

describe('L1 · map, filter, take', () => {
  it('map transforms each item with its index, sync or async', async () => {
    expect(await toArray(map(from(['a', 'b']), (s, i) => `${i}:${s}`))).toEqual(['0:a', '1:b']);
    expect(await toArray(map(from([1, 2]), async (n) => n * 10))).toEqual([10, 20]);
  });

  it('filter keeps matching items, and supports async predicates', async () => {
    const tokens = from(['Hi', '', ' there', '']);
    expect(await toArray(filter(tokens, async (t) => t.length > 0))).toEqual(['Hi', ' there']);
  });

  it('take stops pulling after n items and closes the source', async () => {
    const { iterable, state } = tracked([1, 2, 3, 4, 5]);
    expect(await toArray(take(iterable, 2))).toEqual([1, 2]);
    expect(state.pulls).toBe(2);
    expect(state.closed).toBe(true);
  });

  it('take(0) pulls nothing; take(n) on a short source returns what exists', async () => {
    const { iterable, state } = tracked([1]);
    expect(await toArray(take(iterable, 0))).toEqual([]);
    expect(state.pulls).toBe(0);
    expect(await toArray(take(from([1]), 5))).toEqual([1]);
  });

  it('take rejects a negative or fractional n', () => {
    expect(() => take(from([1]), -1)).toThrow(RangeError);
    expect(() => take(from([1]), 1.5)).toThrow(RangeError);
  });

  it('operators compose lazily', async () => {
    const { iterable, state } = tracked([1, 2, 3, 4, 5, 6, 7, 8]);
    const out = await toArray(take(filter(map(iterable, (n) => n * 2), (n) => n % 4 === 0), 2));
    expect(out).toEqual([4, 8]);
    expect(state.pulls).toBe(4);
  });
});

describe('L2 · merge and tee', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('merge yields items in arrival order across sources', async () => {
    const a = timed([['a1', 10], ['a2', 30]]);
    const b = timed([['b1', 20], ['b2', 5]]);
    const p = toArray(merge(a, b));
    await vi.advanceTimersByTimeAsync(100);
    expect(await p).toEqual(['a1', 'b1', 'b2', 'a2']);
  });

  it('merge of no sources, or of empty sources, is empty', async () => {
    expect(await toArray(merge())).toEqual([]);
    expect(await toArray(merge(from([]), from([])))).toEqual([]);
  });

  it('merge fails if any source fails, and closes the others', async () => {
    const ok = hanging<string>();
    async function* bad(): AsyncGenerator<string> {
      yield 'x';
      throw new Error('tool stream broke');
    }
    const p = toArray(merge(ok.iterable, bad())).catch((e: Error) => e);
    await vi.advanceTimersByTimeAsync(1);
    const err = await p;
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toMatch(/tool stream broke/);
    expect(ok.state.closed).toBe(true);
  });

  it('tee gives every branch every item, pulling the source once per item', async () => {
    const { iterable, state } = tracked(['t1', 't2', 't3']);
    const [ui, log] = tee(iterable, 2);
    const [x, y] = await Promise.all([toArray(ui!), toArray(log!)]);
    expect(x).toEqual(['t1', 't2', 't3']);
    expect(y).toEqual(['t1', 't2', 't3']);
    expect(state.pulls).toBe(4); // 3 items + the final done
  });

  it('tee buffers for a slow branch', async () => {
    const [fast, slow] = tee(from([1, 2, 3]));
    expect(await toArray(fast!)).toEqual([1, 2, 3]);
    expect(await toArray(slow!)).toEqual([1, 2, 3]);
  });

  it('tee closes the source only when every branch stops', async () => {
    const { iterable, state } = tracked([1, 2, 3, 4]);
    const [a, b] = tee(iterable);
    expect(await toArray(take(a!, 1))).toEqual([1]);
    expect(state.closed).toBe(false);
    expect(await toArray(take(b!, 1))).toEqual([1]);
    expect(state.closed).toBe(true);
    expect(() => tee(from([1]), 0)).toThrow(RangeError);
  });
});

describe('L3 · per-chunk timeout and abort', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('passes through when every chunk arrives in time', async () => {
    const p = toArray(withTimeout(timed([['a', 50], ['b', 90], ['c', 10]]), 100));
    await vi.advanceTimersByTimeAsync(200);
    expect(await p).toEqual(['a', 'b', 'c']);
  });

  it('the timeout is per chunk, not for the whole stream', async () => {
    const steps: Array<[number, number]> = Array.from({ length: 10 }, (_, i) => [i, 80]);
    const p = toArray(withTimeout(timed(steps), 100));
    await vi.advanceTimersByTimeAsync(1000);
    expect((await p).length).toBe(10);
  });

  it('throws TimeoutError on a stall and closes the source', async () => {
    const src = hanging<string>();
    const got: string[] = [];
    const p = (async () => {
      for await (const x of withTimeout(src.iterable, 100)) got.push(x);
    })().catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(150);
    const err = await p;
    expect(err).toBeInstanceOf(TimeoutError);
    expect(src.state.closed).toBe(true);
    expect(() => withTimeout(from([1]), 0)).toThrow(RangeError);
  });

  it('abort rejects a pending next with AbortError and closes the source', async () => {
    const src = hanging<string>();
    const ac = new AbortController();
    const p = toArray(withAbort(src.iterable, ac.signal)).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(10);
    ac.abort();
    const err = await p;
    expect(err).toBeInstanceOf(AbortError);
    expect((err as Error).name).toBe('AbortError');
    expect(src.state.closed).toBe(true);
  });

  it('an already-aborted signal fails before pulling anything', async () => {
    const { iterable, state } = tracked([1, 2]);
    const ac = new AbortController();
    ac.abort();
    await expect(toArray(withAbort(iterable, ac.signal))).rejects.toThrow(AbortError);
    expect(state.pulls).toBe(0);
  });

  it('without an abort, withAbort is transparent', async () => {
    const ac = new AbortController();
    expect(await toArray(withAbort(from([1, 2, 3]), ac.signal))).toEqual([1, 2, 3]);
  });
});
