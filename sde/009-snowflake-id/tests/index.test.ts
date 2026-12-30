import { describe, it, expect } from 'vitest';
import {
  Snowflake,
  ClockMovedBackwardsError,
  parseId,
  toBase62,
  fromBase62,
  DEFAULT_EPOCH,
} from '../src/index';

const T0 = DEFAULT_EPOCH + 1_000_000;

/** Returns the values in order, then keeps returning the last one. */
function sequenceClock(values: number[]) {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)]!;
}

function split(id: bigint) {
  return { ts: Number(id >> 22n), worker: Number((id >> 12n) & 1023n), seq: Number(id & 4095n) };
}

describe('L1 · 64-bit ids: timestamp | worker | sequence', () => {
  it('packs the timestamp, worker id and sequence into the right bits', () => {
    const gen = new Snowflake({ workerId: 5, now: () => T0 });
    const id = gen.nextId();
    expect(typeof id).toBe('bigint');
    expect(split(id)).toEqual({ ts: 1_000_000, worker: 5, seq: 0 });
  });

  it('increments the sequence within one millisecond and resets it on the next', () => {
    let t = T0;
    const gen = new Snowflake({ workerId: 1, now: () => t });
    const a = gen.nextId();
    const b = gen.nextId();
    t++;
    const c = gen.nextId();
    expect([split(a).seq, split(b).seq, split(c).seq]).toEqual([0, 1, 0]);
    expect(split(c).ts).toBe(1_000_001);
  });

  it('ids from one generator are unique and strictly increasing', () => {
    let calls = 0;
    const gen = new Snowflake({ workerId: 7, now: () => T0 + Math.floor(calls++ / 100) });
    let prev = -1n;
    const seen = new Set<bigint>();
    for (let i = 0; i < 5000; i++) {
      const id = gen.nextId();
      expect(id > prev).toBe(true);
      seen.add(id);
      prev = id;
    }
    expect(seen.size).toBe(5000);
  });

  it('two workers at the same moment never collide', () => {
    const a = new Snowflake({ workerId: 1, now: () => T0 });
    const b = new Snowflake({ workerId: 2, now: () => T0 });
    expect(a.nextId()).not.toBe(b.nextId());
  });

  it('rejects worker ids outside 0..1023', () => {
    expect(() => new Snowflake({ workerId: -1 })).toThrow(RangeError);
    expect(() => new Snowflake({ workerId: 1024 })).toThrow(RangeError);
    expect(() => new Snowflake({ workerId: 1.5 })).toThrow(RangeError);
  });
});

describe('L2 · sequence overflow and clocks that go backwards', () => {
  it('after 4096 ids in one millisecond, waits for the next millisecond', () => {
    let t = T0;
    let armed = false;
    // Once armed, the clock reports T0 one more time and then moves to T0 + 1.
    const now = () => {
      if (armed) {
        armed = false;
        return t++;
      }
      return t;
    };
    const gen = new Snowflake({ workerId: 3, now });
    for (let i = 0; i < 4096; i++) gen.nextId();
    armed = true;
    const id = gen.nextId();
    expect(split(id)).toEqual({ ts: 1_000_001, worker: 3, seq: 0 });
  });

  it('throws ClockMovedBackwardsError by default', () => {
    const gen = new Snowflake({ workerId: 1, now: sequenceClock([T0, T0 - 5]) });
    gen.nextId();
    expect(() => gen.nextId()).toThrow(ClockMovedBackwardsError);
  });

  it('the error carries the drift', () => {
    const gen = new Snowflake({ workerId: 1, now: sequenceClock([T0, T0 - 5]) });
    gen.nextId();
    try {
      gen.nextId();
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ClockMovedBackwardsError);
      expect((e as ClockMovedBackwardsError).driftMs).toBe(5);
    }
  });

  it("'wait' mode waits out a small backwards jump and keeps ids increasing", () => {
    const now = sequenceClock([T0, T0 - 3, T0 - 2, T0 - 1, T0, T0]);
    const gen = new Snowflake({ workerId: 1, now, onClockBackwards: 'wait', maxWaitMs: 10 });
    const a = gen.nextId();
    const b = gen.nextId();
    expect(b > a).toBe(true);
    expect(split(b)).toEqual({ ts: 1_000_000, worker: 1, seq: 1 });
  });

  it("'wait' mode still throws when the jump is larger than maxWaitMs", () => {
    const gen = new Snowflake({
      workerId: 1,
      now: sequenceClock([T0, T0 - 500]),
      onClockBackwards: 'wait',
      maxWaitMs: 10,
    });
    gen.nextId();
    expect(() => gen.nextId()).toThrow(/backwards/);
  });

  it('rejects a clock earlier than the epoch', () => {
    const gen = new Snowflake({ workerId: 1, now: () => DEFAULT_EPOCH - 1 });
    expect(() => gen.nextId()).toThrow(RangeError);
  });
});

describe('L3 · parsing, base62 and custom epochs', () => {
  it('parse() returns the original parts', () => {
    const gen = new Snowflake({ workerId: 42, now: () => T0 });
    gen.nextId();
    const id = gen.nextId();
    expect(gen.parse(id)).toEqual({ timestamp: T0, workerId: 42, sequence: 1 });
    expect(parseId(id)).toEqual({ timestamp: T0, workerId: 42, sequence: 1 });
  });

  it('a custom epoch shifts the stored timestamp but parses back to the same time', () => {
    const epoch = Date.UTC(2020, 0, 1);
    const t = Date.UTC(2025, 5, 1);
    const gen = new Snowflake({ workerId: 9, now: () => t, epoch });
    const id = gen.nextId();
    expect(split(id).ts).toBe(t - epoch);
    expect(gen.parse(id).timestamp).toBe(t);
    expect(parseId(id, epoch)).toEqual({ timestamp: t, workerId: 9, sequence: 0 });
  });

  it('base62 round-trips, including 0 and the largest 63-bit value', () => {
    for (const n of [0n, 1n, 61n, 62n, 3843n, 2n ** 63n - 1n]) {
      expect(fromBase62(toBase62(n))).toBe(n);
    }
    expect(toBase62(0n)).toBe('0');
    expect(toBase62(61n)).toBe('z');
    expect(toBase62(62n)).toBe('10');
  });

  it('base62 rejects bad input', () => {
    expect(() => fromBase62('abc$')).toThrow(RangeError);
    expect(() => fromBase62('')).toThrow(RangeError);
    expect(() => toBase62(-1n)).toThrow(RangeError);
  });

  it('padded base62 codes sort in the same order as the ids', () => {
    let t = T0;
    const gen = new Snowflake({ workerId: 1, now: () => t });
    const ids: bigint[] = [];
    for (let i = 0; i < 50; i++) {
      ids.push(gen.nextId());
      t += 37;
    }
    const codes = ids.map((id) => toBase62(id).padStart(11, '0'));
    expect([...codes].sort()).toEqual(codes);
  });
});
