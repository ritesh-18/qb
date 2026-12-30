import { describe, it, expect, vi, afterEach } from 'vitest';
import { TaskGroup, TaskGroupError, CancelledError } from '../src/index';

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise<void>((r) => setImmediate(r));

/** A task that waits until its signal aborts, then rejects with the abort reason (a well-behaved task). */
const untilAborted = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => {
    if (signal.aborted) return reject(signal.reason);
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });

/** Catches the rejection so we can inspect it. */
async function rejection(p: Promise<unknown>): Promise<unknown> {
  try {
    await p;
  } catch (err) {
    return err;
  }
  throw new Error('expected a rejection');
}

afterEach(() => {
  vi.useRealTimers();
});

describe('L1 · run waits for every task', () => {
  it('settles only after all spawned tasks finish, with the body result', async () => {
    const a = deferred<number>();
    const b = deferred<number>();
    let done = false;
    const p = TaskGroup.run(async (g) => {
      g.spawn(() => a.promise);
      g.spawn(() => b.promise);
      return 'body';
    }).then((v) => {
      done = true;
      return v;
    });
    await flush();
    expect(done).toBe(false);
    a.resolve(1);
    await flush();
    expect(done).toBe(false);
    b.resolve(2);
    await expect(p).resolves.toBe('body');
  });

  it('starts tasks at once and spawn returns each task result', async () => {
    const log: string[] = [];
    const gate = deferred();
    const result = await TaskGroup.run(async (g) => {
      const x = g.spawn(async () => {
        log.push('start x');
        await gate.promise;
        return 10;
      });
      const y = g.spawn(async () => {
        log.push('start y');
        await gate.promise;
        return 20;
      });
      expect(log).toEqual(['start x', 'start y']);
      gate.resolve();
      return (await x) + (await y);
    });
    expect(result).toBe(30);
  });

  it('also waits for tasks spawned by other tasks', async () => {
    const late = deferred();
    let lateDone = false;
    const p = TaskGroup.run((g) => {
      g.spawn(async () => {
        await Promise.resolve();
        g.spawn(async () => {
          await late.promise;
          lateDone = true;
        });
      });
      return 'ok';
    });
    await flush();
    late.resolve();
    await expect(p).resolves.toBe('ok');
    expect(lateDone).toBe(true);
  });

  it('works with an empty, synchronous body', async () => {
    await expect(TaskGroup.run(() => 42)).resolves.toBe(42);
  });

  it('refuses spawn after the group has finished', async () => {
    let leaked: TaskGroup | undefined;
    await TaskGroup.run((g) => {
      leaked = g;
    });
    expect(() => leaked!.spawn(async () => 1)).toThrow(/closed/);
  });

  it('passes the group signal to every task, not aborted on success', async () => {
    const seen: boolean[] = [];
    await TaskGroup.run((g) => {
      g.spawn((signal) => {
        seen.push(signal === g.signal, signal.aborted);
      });
    });
    expect(seen).toEqual([true, false]);
  });
});

describe('L2 · fail fast, cancel siblings, aggregate errors', () => {
  it('the first failure aborts siblings with a CancelledError("task-failed")', async () => {
    const boom = new Error('boom');
    let reason: unknown;
    const p = TaskGroup.run((g) => {
      g.spawn(async (signal) => {
        try {
          await untilAborted(signal);
        } finally {
          reason = signal.reason;
        }
      });
      g.spawn(async () => {
        throw boom;
      });
    });
    await rejection(p);
    expect(reason).toBeInstanceOf(CancelledError);
    expect((reason as CancelledError).reason).toBe('task-failed');
    expect((reason as CancelledError).cause).toBe(boom);
  });

  it('rejects with TaskGroupError holding only real errors, not cancellations', async () => {
    const boom = new Error('boom');
    const err = await rejection(
      TaskGroup.run((g) => {
        g.spawn(untilAborted);
        g.spawn((signal) =>
          untilAborted(signal).catch(() => {
            throw new DOMException('aborted', 'AbortError');
          }),
        );
        g.spawn(() => Promise.reject(boom));
      }),
    );
    expect(err).toBeInstanceOf(TaskGroupError);
    expect((err as TaskGroupError).errors).toEqual([boom]);
  });

  it('collects every real failure, including ones that happen during cancellation', async () => {
    const first = new Error('first');
    const second = new TypeError('cleanup broke');
    const err = await rejection(
      TaskGroup.run((g) => {
        g.spawn(async (signal) => {
          await untilAborted(signal).catch(() => {});
          throw second;
        });
        g.spawn(async () => {
          throw first;
        });
      }),
    );
    expect((err as TaskGroupError).errors).toEqual([first, second]);
  });

  it('still waits for a task that ignores cancellation', async () => {
    const stubborn = deferred();
    let settled = false;
    const p = TaskGroup.run((g) => {
      g.spawn(() => stubborn.promise);
      g.spawn(async () => {
        throw new Error('boom');
      });
    }).catch((e) => {
      settled = true;
      return e;
    });
    await flush();
    expect(settled).toBe(false);
    stubborn.resolve();
    expect(await p).toBeInstanceOf(TaskGroupError);
  });

  it('a throwing body counts as a failure and cancels the tasks', async () => {
    let aborted = false;
    const err = await rejection(
      TaskGroup.run((g) => {
        g.spawn(async (signal) => {
          await untilAborted(signal).catch(() => (aborted = true));
        });
        throw new RangeError('bad body');
      }),
    );
    expect(aborted).toBe(true);
    expect((err as TaskGroupError).errors[0]).toBeInstanceOf(RangeError);
  });

  it('the promise from spawn rejects with that task error', async () => {
    const boom = new Error('boom');
    let fromSpawn: unknown;
    await rejection(
      TaskGroup.run(async (g) => {
        fromSpawn = await rejection(g.spawn(() => Promise.reject(boom)));
      }),
    );
    expect(fromSpawn).toBe(boom);
  });
});

describe('L3 · timeouts, nesting, cleanup', () => {
  it('timeoutMs cancels the group with CancelledError("timeout")', async () => {
    vi.useFakeTimers();
    let abortedAt = -1;
    const p = TaskGroup.run(
      (g) => {
        g.spawn((signal) => {
          signal.addEventListener('abort', () => (abortedAt = Date.now()));
          return untilAborted(signal);
        });
      },
      { timeoutMs: 100 },
    );
    const err = rejection(p);
    const start = Date.now();
    await vi.advanceTimersByTimeAsync(99);
    expect(abortedAt).toBe(-1);
    await vi.advanceTimersByTimeAsync(1);
    const e = await err;
    expect(e).toBeInstanceOf(CancelledError);
    expect((e as CancelledError).reason).toBe('timeout');
    expect(abortedAt - start).toBe(100);
  });

  it('clears its timer when it finishes early', async () => {
    vi.useFakeTimers();
    await TaskGroup.run((g) => g.spawn(async () => 1), { timeoutMs: 5000 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('an outer AbortSignal cancels the group with reason "aborted"', async () => {
    const outer = new AbortController();
    const p = rejection(TaskGroup.run((g) => void g.spawn(untilAborted), { signal: outer.signal }));
    await flush();
    outer.abort();
    const e = await p;
    expect(e).toBeInstanceOf(CancelledError);
    expect((e as CancelledError).reason).toBe('aborted');
  });

  it('a parent failure cancels its subgroup with reason "parent-cancelled"', async () => {
    const boom = new Error('boom');
    let childReason: unknown;
    const err = await rejection(
      TaskGroup.run((g) => {
        g.subgroup((child) => {
          child.spawn(async (signal) => {
            await untilAborted(signal).catch(() => {});
            childReason = signal.reason;
          });
        });
        g.spawn(async () => {
          await Promise.resolve();
          throw boom;
        });
      }),
    );
    expect((childReason as CancelledError).reason).toBe('parent-cancelled');
    expect((err as TaskGroupError).errors).toEqual([boom]);
  });

  it('a failed subgroup is a failed task of the parent, and cancels its siblings', async () => {
    const inner = new Error('inner');
    let siblingCancelled = false;
    const err = await rejection(
      TaskGroup.run((g) => {
        g.spawn((signal) => untilAborted(signal).catch(() => void (siblingCancelled = true)));
        g.subgroup((child) => {
          child.spawn(() => Promise.reject(inner));
        });
      }),
    );
    expect(siblingCancelled).toBe(true);
    const childErr = (err as TaskGroupError).errors[0] as TaskGroupError;
    expect(childErr).toBeInstanceOf(TaskGroupError);
    expect(childErr.errors).toEqual([inner]);
  });

  it('a subgroup timeout fails the parent', async () => {
    vi.useFakeTimers();
    const p = rejection(
      TaskGroup.run((g) => {
        g.subgroup((child) => void child.spawn(untilAborted), { timeoutMs: 50 });
      }),
    );
    await vi.advanceTimersByTimeAsync(50);
    const err = (await p) as TaskGroupError;
    expect(err).toBeInstanceOf(TaskGroupError);
    expect((err.errors[0] as CancelledError).reason).toBe('timeout');
  });

  it('runs deferred cleanups last-in-first-out, after all tasks, even on failure', async () => {
    const log: string[] = [];
    const cleanupErr = new Error('cleanup failed');
    const err = await rejection(
      TaskGroup.run((g) => {
        g.defer(() => void log.push('cleanup 1'));
        g.defer(async () => {
          log.push('cleanup 2');
          throw cleanupErr;
        });
        g.spawn(async (signal) => {
          try {
            await untilAborted(signal);
          } finally {
            log.push('task finally');
          }
        });
        g.spawn(() => Promise.reject(new Error('boom')));
      }),
    );
    expect(log).toEqual(['task finally', 'cleanup 2', 'cleanup 1']);
    expect((err as TaskGroupError).errors.map((e) => (e as Error).message)).toEqual(['boom', 'cleanup failed']);
  });

  it('runs cleanups on success too', async () => {
    const log: string[] = [];
    const v = await TaskGroup.run((g) => {
      g.defer(() => void log.push('closed'));
      g.spawn(async () => void log.push('task'));
      return 'ok';
    });
    expect(v).toBe('ok');
    expect(log).toEqual(['task', 'closed']);
  });
});
