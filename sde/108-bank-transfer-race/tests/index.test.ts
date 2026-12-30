import { describe, it, expect, vi, afterEach } from 'vitest';
import { mulberry32, Scheduler, DeadlockError, AsyncMutex, LockTimeoutError, Bank, type Pause } from '../src/index';

type Method = 'transferNaive' | 'transferLocked' | 'transferOrdered';
type Transfer = [from: string, to: string, amount: number];

/** Runs each transfer as its own task under one scheduler. */
async function simulate(bank: Bank, method: Method, transfers: Transfer[], opts: { seed?: number; pick?: (r: readonly string[]) => number }) {
  const s = new Scheduler(opts);
  transfers.forEach(([from, to, amount], i) => {
    s.spawn(`t${i + 1}`, (pause: Pause) => bank[method](from, to, amount, pause));
  });
  return s.run();
}

const roundRobin = () => 0; // always resume the task that has waited longest

afterEach(() => {
  vi.useRealTimers();
});

describe('L1 · deterministic scheduler and the naive transfer', () => {
  it('mulberry32 is deterministic and returns numbers in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const xs = Array.from({ length: 1000 }, () => a());
    expect(Array.from({ length: 1000 }, () => b())).toEqual(xs);
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(mulberry32(43)()).not.toBe(xs[0]);
  });

  it('runs every task to the end and returns the resume trace', async () => {
    const log: string[] = [];
    const s = new Scheduler({ pick: roundRobin });
    for (const name of ['a', 'b']) {
      s.spawn(name, async (pause) => {
        log.push(`${name}1`);
        await pause();
        log.push(`${name}2`);
        await pause();
        log.push(`${name}3`);
      });
    }
    const trace = await s.run();
    expect(trace).toEqual(['a', 'b', 'a', 'b', 'a', 'b']);
    expect(log).toEqual(['a1', 'b1', 'a2', 'b2', 'a3', 'b3']);
  });

  it('the same seed gives the same interleaving; different seeds explore others', async () => {
    const traceFor = (seed: number) => {
      const s = new Scheduler({ seed });
      for (const name of ['x', 'y', 'z']) {
        s.spawn(name, async (pause) => {
          await pause();
          await pause();
        });
      }
      return s.run();
    };
    expect(await traceFor(7)).toEqual(await traceFor(7));
    const distinct = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) distinct.add((await traceFor(seed)).join(''));
    expect(distinct.size).toBeGreaterThan(1);
  });

  it('run rejects with the error a task throws', async () => {
    const s = new Scheduler();
    s.spawn('ok', async () => {});
    s.spawn('bad', async () => {
      throw new TypeError('task broke');
    });
    await expect(s.run()).rejects.toThrow(TypeError);
  });

  it('naive transfer is correct when nothing interleaves, and validates input', async () => {
    const bank = new Bank({ A: 100, B: 0 });
    await expect(bank.transferNaive('A', 'B', 30)).resolves.toBe(true);
    await expect(bank.transferNaive('A', 'B', 500)).resolves.toBe(false);
    expect([bank.balance('A'), bank.balance('B')]).toEqual([70, 30]);
    await expect(bank.transferNaive('A', 'A', 1)).rejects.toThrow(RangeError);
    await expect(bank.transferNaive('A', 'B', 0)).rejects.toThrow(RangeError);
    await expect(bank.transferNaive('A', 'Z', 1)).rejects.toThrow(/unknown account/);
  });

  it('naive transfer loses money under round-robin interleaving', async () => {
    const bank = new Bank({ A: 100, B: 100, C: 0 });
    await simulate(bank, 'transferNaive', [['A', 'C', 10], ['B', 'C', 10]], { pick: roundRobin });
    expect(bank.balance('C')).toBe(10); // both read C = 0, the second write wins
    expect(bank.total()).toBe(190);
  });

  it('some seeded interleaving breaks the invariant for the naive version', async () => {
    let broken = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const bank = new Bank({ A: 100, B: 100, C: 100 });
      await simulate(bank, 'transferNaive', [['A', 'B', 30], ['A', 'C', 50], ['B', 'C', 70]], { seed });
      if (bank.total() !== 300) broken++;
    }
    expect(broken).toBeGreaterThan(0);
  });
});

describe('L2 · async mutex fixes it', () => {
  it('mutex grants the lock first come, first served', async () => {
    const m = new AsyncMutex();
    const order: number[] = [];
    const r1 = await m.acquire();
    const p2 = m.acquire().then((r) => (order.push(2), r));
    const p3 = m.acquire().then((r) => (order.push(3), r));
    expect(m.locked).toBe(true);
    expect(m.waiting).toBe(2);
    r1();
    const r2 = await p2;
    expect(order).toEqual([2]);
    r2();
    (await p3)();
    expect(order).toEqual([2, 3]);
    expect(m.locked).toBe(false);
  });

  it('calling release twice does not release the next holder', async () => {
    const m = new AsyncMutex();
    const r1 = await m.acquire();
    const p2 = m.acquire();
    r1();
    await p2; // holder 2 has it now
    const p3 = m.acquire();
    let got3 = false;
    void p3.then(() => (got3 = true));
    r1(); // stale release
    await Promise.resolve();
    await Promise.resolve();
    expect(got3).toBe(false);
    expect(m.locked).toBe(true);
  });

  it('runExclusive releases the lock when the function throws', async () => {
    const m = new AsyncMutex();
    await expect(m.runExclusive(() => Promise.reject(new SyntaxError('bad')))).rejects.toThrow(SyntaxError);
    expect(m.locked).toBe(false);
    await expect(m.runExclusive(() => 5)).resolves.toBe(5);
  });

  it('the interleaving that lost money is now safe', async () => {
    const bank = new Bank({ A: 100, B: 100, C: 0 });
    await simulate(bank, 'transferLocked', [['A', 'C', 10], ['B', 'C', 10]], { pick: roundRobin });
    expect(bank.balance('C')).toBe(20);
    expect(bank.total()).toBe(200);
  });

  it('keeps the total and never goes negative across 100 seeded interleavings', async () => {
    for (let seed = 1; seed <= 100; seed++) {
      const bank = new Bank({ A: 100, B: 100, C: 100 });
      await simulate(
        bank,
        'transferLocked',
        [['A', 'B', 30], ['A', 'C', 50], ['B', 'C', 70], ['A', 'B', 40]],
        { seed },
      );
      expect(bank.total()).toBe(300);
      for (const id of ['A', 'B', 'C']) expect(bank.balance(id)).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('L3 · deadlock and lock ordering', () => {
  it('transferLocked deadlocks on A→B and B→A, and the scheduler reports it', async () => {
    const bank = new Bank({ A: 100, B: 100 });
    const err = await simulate(bank, 'transferLocked', [['A', 'B', 10], ['B', 'A', 10]], { pick: roundRobin }).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(DeadlockError);
    expect((err as DeadlockError).blocked).toEqual(['t1', 't2']);
  });

  it('a deadlocking seed reproduces the same trace every time', async () => {
    const cycle: Transfer[] = [['A', 'B', 10], ['B', 'C', 10], ['C', 'A', 10]];
    const attempt = (seed: number) =>
      simulate(new Bank({ A: 50, B: 50, C: 50 }), 'transferLocked', cycle, { seed }).then(
        () => undefined,
        (e: unknown) => e as DeadlockError,
      );
    let found: { seed: number; trace: string[] } | undefined;
    for (let seed = 1; seed <= 100 && !found; seed++) {
      const e = await attempt(seed);
      if (e instanceof DeadlockError) found = { seed, trace: e.trace };
    }
    expect(found).toBeDefined();
    const again = await attempt(found!.seed);
    expect(again).toBeInstanceOf(DeadlockError);
    expect(again!.trace).toEqual(found!.trace);
  });

  it('transferOrdered never deadlocks and keeps the total, for 200 seeds', async () => {
    const cycle: Transfer[] = [['A', 'B', 10], ['B', 'A', 20], ['B', 'C', 30], ['C', 'A', 40]];
    for (let seed = 1; seed <= 200; seed++) {
      const bank = new Bank({ A: 50, B: 50, C: 50 });
      await simulate(bank, 'transferOrdered', cycle, { seed });
      expect(bank.total()).toBe(150);
    }
    const bank = new Bank({ A: 100, B: 100 });
    await simulate(bank, 'transferOrdered', [['A', 'B', 10], ['B', 'A', 10]], { pick: roundRobin });
    expect([bank.balance('A'), bank.balance('B')]).toEqual([100, 100]);
  });

  it('detects a task waiting on a lock that is never released', async () => {
    const m = new AsyncMutex();
    const s = new Scheduler({ pick: roundRobin });
    s.spawn('leaker', async () => {
      await m.acquire(); // forgets to release
    });
    s.spawn('waiter', async (pause) => {
      await pause();
      await m.acquire();
    });
    await expect(s.run()).rejects.toThrow(DeadlockError);
  });

  it('acquire with timeoutMs rejects with LockTimeoutError and leaves the queue', async () => {
    vi.useFakeTimers();
    const m = new AsyncMutex();
    const r1 = await m.acquire();
    const p = m.acquire({ timeoutMs: 200 });
    const check = expect(p).rejects.toThrow(LockTimeoutError);
    await vi.advanceTimersByTimeAsync(199);
    expect(m.waiting).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    await check;
    expect(m.waiting).toBe(0);
    r1();
    expect(m.locked).toBe(false); // the timed-out waiter must not be handed the lock
  });

  it('a waiter that gets the lock in time is not rejected later', async () => {
    vi.useFakeTimers();
    const m = new AsyncMutex();
    const r1 = await m.acquire();
    const p = m.acquire({ timeoutMs: 200 });
    await vi.advanceTimersByTimeAsync(50);
    r1();
    const r2 = await p;
    await vi.advanceTimersByTimeAsync(500);
    expect(m.locked).toBe(true);
    r2();
    expect(vi.getTimerCount()).toBe(0);
  });
});
