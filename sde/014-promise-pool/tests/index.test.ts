import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { runPool, runPoolSettled, PromisePool, AbortError, type Task } from '../src/index';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

/** Builds tasks that wait `ms` (fake time) and track how many run at once. */
function tracker() {
  const t = { active: 0, max: 0, started: [] as number[] };
  const make =
    <T>(id: number, ms: number, value: T, fail = false): Task<T> =>
    async () => {
      t.started.push(id);
      t.active++;
      t.max = Math.max(t.max, t.active);
      await new Promise((r) => setTimeout(r, ms));
      t.active--;
      if (fail) throw new Error(`task ${id} failed`);
      return value;
    };
  return { t, make };
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('L1 · limited concurrency, ordered results', () => {
  it('returns results in input order, not finish order', async () => {
    const { make } = tracker();
    const p = runPool([make(0, 30, 'a'), make(1, 10, 'b'), make(2, 20, 'c')], 3);
    await vi.advanceTimersByTimeAsync(30);
    await expect(p).resolves.toEqual(['a', 'b', 'c']);
  });

  it('never runs more than `concurrency` tasks at once', async () => {
    const { t, make } = tracker();
    const tasks = Array.from({ length: 10 }, (_, i) => make(i, 10 + (i % 3) * 5, i));
    const p = runPool(tasks, 3);
    await vi.advanceTimersByTimeAsync(200);
    await expect(p).resolves.toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(t.max).toBe(3);
  });

  it('starts a new task as soon as a slot frees up', async () => {
    const { t, make } = tracker();
    const p = runPool([make(0, 100, 0), make(1, 10, 1), make(2, 10, 2)], 2);
    await vi.advanceTimersByTimeAsync(10);
    expect(t.started).toEqual([0, 1, 2]); // task 2 did not wait for task 0
    await vi.advanceTimersByTimeAsync(100);
    await p;
  });

  it('handles an empty task list', async () => {
    await expect(runPool([], 4)).resolves.toEqual([]);
  });

  it('rejects an invalid concurrency with RangeError', async () => {
    await expect(runPool([], 0)).rejects.toThrow(RangeError);
    await expect(runPool([], 1.5)).rejects.toThrow(RangeError);
  });
});

describe('L2 · error handling modes', () => {
  it('by default rejects with the first error and starts no new tasks', async () => {
    const { t, make } = tracker();
    const tasks = [make(0, 10, 0, true), make(1, 50, 1), make(2, 10, 2), make(3, 10, 3)];
    const p = runPool(tasks, 2);
    const check = expect(p).rejects.toThrow('task 0 failed');
    await vi.advanceTimersByTimeAsync(100);
    await check;
    expect(t.started).toEqual([0, 1]);
  });

  it('a task that throws synchronously is treated like a rejection', async () => {
    const bad: Task<number> = () => {
      throw new TypeError('sync');
    };
    await expect(runPool([bad], 1)).rejects.toThrow(TypeError);
  });

  it('stopOnError: false runs everything and throws AggregateError in input order', async () => {
    const { t, make } = tracker();
    const tasks = [make(0, 30, 0), make(1, 20, 1, true), make(2, 10, 2, true), make(3, 5, 3)];
    const p = runPool(tasks, 4, { stopOnError: false });
    const caught = p.catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(50);
    const err = await caught;
    expect(err).toBeInstanceOf(AggregateError);
    expect((err as AggregateError).errors.map((e: Error) => e.message)).toEqual(['task 1 failed', 'task 2 failed']);
    expect(t.started).toEqual([0, 1, 2, 3]);
  });

  it('runPoolSettled reports every outcome in order', async () => {
    const { make } = tracker();
    const p = runPoolSettled([make(0, 10, 'x'), make(1, 5, 'y', true), make(2, 1, 'z')], 2);
    await vi.advanceTimersByTimeAsync(20);
    const out = await p;
    expect(out.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
    expect(out[0]).toEqual({ status: 'fulfilled', value: 'x' });
    expect(((out[1] as PromiseRejectedResult).reason as Error).message).toBe('task 1 failed');
  });
});

describe('L3 · PromisePool: dynamic add, pause, progress, abort', () => {
  it('add() returns each task result and respects concurrency', async () => {
    const { t, make } = tracker();
    const pool = new PromisePool<number>({ concurrency: 2 });
    const results = [pool.add(make(0, 10, 0)), pool.add(make(1, 10, 1)), pool.add(make(2, 10, 2))];
    expect(pool.running).toBe(2);
    expect(pool.pending).toBe(1);
    await vi.advanceTimersByTimeAsync(20);
    await expect(Promise.all(results)).resolves.toEqual([0, 1, 2]);
    expect(t.max).toBe(2);
  });

  it('pause stops new tasks from starting; resume continues', async () => {
    const pool = new PromisePool<string>({ concurrency: 1 });
    const d = deferred<string>();
    const first = pool.add(() => d.promise);
    const second = vi.fn(async () => 'second');
    const p2 = pool.add(second);
    pool.pause();
    d.resolve('first');
    await first;
    await Promise.resolve();
    expect(second).not.toHaveBeenCalled();
    expect(pool.pending).toBe(1);
    pool.resume();
    await expect(p2).resolves.toBe('second');
  });

  it('calls onProgress after each task settles and onIdle resolves at the end', async () => {
    const { make } = tracker();
    const onProgress = vi.fn();
    const pool = new PromisePool<number>({ concurrency: 1, onProgress });
    pool.add(make(0, 10, 0)).catch(() => {});
    pool.add(make(1, 10, 1, true)).catch(() => {});
    const idle = pool.onIdle();
    await vi.advanceTimersByTimeAsync(20);
    await idle;
    expect(onProgress.mock.calls.map((c) => c[0])).toEqual([
      { completed: 1, failed: 0, running: 0, pending: 1 },
      { completed: 2, failed: 1, running: 0, pending: 0 },
    ]);
  });

  it('aborting rejects queued tasks with AbortError but lets running ones finish', async () => {
    const ac = new AbortController();
    const pool = new PromisePool<string>({ concurrency: 1, signal: ac.signal });
    const d = deferred<string>();
    const running = pool.add(() => d.promise);
    const queuedFn = vi.fn(async () => 'never');
    const queued = pool.add(queuedFn);
    ac.abort();
    await expect(queued).rejects.toThrow(AbortError);
    await expect(pool.add(async () => 'late')).rejects.toThrow(AbortError);
    d.resolve('done');
    await expect(running).resolves.toBe('done');
    expect(queuedFn).not.toHaveBeenCalled();
  });

  it('onIdle resolves immediately for an empty pool and rejects bad concurrency', async () => {
    expect(() => new PromisePool({ concurrency: 0 })).toThrow(RangeError);
    const pool = new PromisePool<number>({ concurrency: 2 });
    await expect(pool.onIdle()).resolves.toBeUndefined();
  });
});
