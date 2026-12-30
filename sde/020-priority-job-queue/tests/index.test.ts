import { describe, it, expect, vi, afterEach } from 'vitest';
import { PriorityQueue, JobQueue } from '../src/index';

afterEach(() => {
  vi.useRealTimers();
});

/** A handler that records the order jobs start in. */
function recordingHandler<T>(fail: (data: T, attempt: number) => boolean = () => false) {
  const order: T[] = [];
  const handler = vi.fn(async (data: T, ctx: { id: string; attempt: number }) => {
    order.push(data);
    await Promise.resolve();
    if (fail(data, ctx.attempt)) throw new Error(`fail ${String(data)}`);
    return `done ${String(data)}`;
  });
  return { order, handler };
}

describe('L1 · stable binary heap', () => {
  it('pops the lowest priority number first', () => {
    const pq = new PriorityQueue<string>();
    pq.push('low', 5);
    pq.push('urgent', 0);
    pq.push('normal', 2);
    expect(pq.peek()).toBe('urgent');
    expect([pq.pop(), pq.pop(), pq.pop()]).toEqual(['urgent', 'normal', 'low']);
  });

  it('equal priorities come out in insertion order', () => {
    const pq = new PriorityQueue<number>();
    for (let i = 0; i < 20; i++) pq.push(i, i % 2); // evens priority 0, odds priority 1
    const out: number[] = [];
    while (pq.size > 0) out.push(pq.pop()!);
    expect(out).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19]);
  });

  it('returns undefined when empty and tracks size', () => {
    const pq = new PriorityQueue<string>();
    expect(pq.pop()).toBeUndefined();
    expect(pq.peek()).toBeUndefined();
    pq.push('a', 1);
    expect(pq.size).toBe(1);
    pq.pop();
    expect(pq.size).toBe(0);
  });

  it('rejects NaN priority', () => {
    const pq = new PriorityQueue<string>();
    expect(() => pq.push('x', Number.NaN)).toThrow(RangeError);
  });

  it('handles 100k push/pop quickly and in sorted order', () => {
    const pq = new PriorityQueue<number>();
    let seed = 7;
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31);
    const start = performance.now();
    for (let i = 0; i < 100_000; i++) {
      const p = rand() % 1000;
      pq.push(p, p);
    }
    let prev = -1;
    let sorted = true;
    while (pq.size > 0) {
      const v = pq.pop()!;
      if (v < prev) sorted = false;
      prev = v;
    }
    expect(sorted).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L2 · workers, concurrency and retries', () => {
  it('runs jobs by priority once started', async () => {
    const { order, handler } = recordingHandler<string>();
    const q = new JobQueue(handler, { concurrency: 1 });
    q.add('report', { priority: 5 });
    q.add('payment', { priority: 0 });
    q.add('email', { priority: 2 });
    q.add('email-2', { priority: 2 });
    expect(handler).not.toHaveBeenCalled();
    q.start();
    await q.onIdle();
    expect(order).toEqual(['payment', 'email', 'email-2', 'report']);
  });

  it('stores results and status', async () => {
    const { handler } = recordingHandler<string>();
    const q = new JobQueue(handler);
    const id = q.add('a');
    expect(q.get(id)!.status).toBe('waiting');
    q.start();
    await q.onIdle();
    expect(q.get(id)).toMatchObject({ status: 'completed', result: 'done a', attempts: 1 });
    expect(q.get('nope')).toBeUndefined();
  });

  it('never runs more than `concurrency` jobs at once', async () => {
    let active = 0;
    let max = 0;
    const q = new JobQueue(
      async () => {
        active++;
        max = Math.max(max, active);
        for (let i = 0; i < 5; i++) await Promise.resolve();
        active--;
      },
      { concurrency: 3 },
    );
    for (let i = 0; i < 10; i++) q.add(i);
    q.start();
    await q.onIdle();
    expect(max).toBe(3);
  });

  it('retries a failing job up to maxAttempts, then marks it failed', async () => {
    const { handler } = recordingHandler<string>((d, attempt) => d === 'flaky' ? attempt < 3 : true);
    const q = new JobQueue(handler, { maxAttempts: 3 });
    const flaky = q.add('flaky');
    const broken = q.add('broken', { maxAttempts: 2 });
    q.start();
    await q.onIdle();
    expect(q.get(flaky)).toMatchObject({ status: 'completed', attempts: 3 });
    expect(q.get(broken)).toMatchObject({ status: 'failed', attempts: 2 });
    expect((q.get(broken)!.error as Error).message).toBe('fail broken');
  });

  it('validates options', () => {
    const { handler } = recordingHandler<string>();
    expect(() => new JobQueue(handler, { concurrency: 0 })).toThrow(RangeError);
    const q = new JobQueue(handler);
    expect(() => q.add('x', { maxAttempts: 0 })).toThrow(RangeError);
  });
});

describe('L3 · dependencies, cancellation, delays, aging', () => {
  it('a job waits for all its dependencies to complete', async () => {
    const { order, handler } = recordingHandler<string>();
    const q = new JobQueue(handler, { concurrency: 4 });
    const build = q.add('build');
    const test = q.add('test');
    const deploy = q.add('deploy', { dependsOn: [build, test], priority: -10 });
    expect(q.get(deploy)!.status).toBe('blocked');
    q.start();
    await q.onIdle();
    expect(order).toEqual(['build', 'test', 'deploy']);
    expect(() => q.add('x', { dependsOn: ['job-999'] })).toThrow(RangeError);
  });

  it('a failed dependency cancels its dependents, transitively', async () => {
    const { handler } = recordingHandler<string>((d) => d === 'migrate');
    const q = new JobQueue(handler);
    const migrate = q.add('migrate');
    const deploy = q.add('deploy', { dependsOn: [migrate] });
    const notify = q.add('notify', { dependsOn: [deploy] });
    q.start();
    await q.onIdle();
    expect(q.get(deploy)!.status).toBe('cancelled');
    expect(q.get(notify)!.status).toBe('cancelled');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('cancel works for waiting jobs only', async () => {
    const { order, handler } = recordingHandler<string>();
    const q = new JobQueue(handler);
    const a = q.add('a');
    const b = q.add('b');
    expect(q.cancel(b)).toBe(true);
    expect(q.cancel(b)).toBe(false);
    q.start();
    await q.onIdle();
    expect(order).toEqual(['a']);
    expect(q.cancel(a)).toBe(false); // already completed
    expect(q.get(b)!.status).toBe('cancelled');
  });

  it('delayed jobs become ready after their delay', async () => {
    vi.useFakeTimers();
    const { order, handler } = recordingHandler<string>();
    const q = new JobQueue(handler);
    q.start();
    const later = q.add('later', { delayMs: 1000 });
    q.add('now');
    await vi.advanceTimersByTimeAsync(999);
    expect(order).toEqual(['now']);
    expect(q.get(later)!.status).toBe('delayed');
    await vi.advanceTimersByTimeAsync(1);
    await q.onIdle();
    expect(order).toEqual(['now', 'later']);
  });

  it('aging lets an old low-priority job beat a newer high-priority one', async () => {
    let t = 0;
    const { order, handler } = recordingHandler<string>();
    const aged = new JobQueue(handler, { agingMs: 100, now: () => t });
    aged.add('old-low', { priority: 5 }); // waited 1000ms by the time "new-high" arrives
    t = 1000;
    aged.add('new-high', { priority: 0 });
    aged.start();
    await aged.onIdle();
    expect(order).toEqual(['old-low', 'new-high']);

    order.length = 0;
    t = 0;
    const plain = new JobQueue(handler, { now: () => t });
    plain.add('old-low', { priority: 5 });
    t = 1000;
    plain.add('new-high', { priority: 0 });
    plain.start();
    await plain.onIdle();
    expect(order).toEqual(['new-high', 'old-low']);
  });
});
