import { describe, it, expect } from 'vitest';
import { GCounter, PNCounter, LWWRegister, ORSet, mergeAll, checkMergeLaws, type Mergeable } from '../src/index';

/** Small seeded PRNG so random tests are reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randInt = (rng: () => number, n: number) => Math.floor(rng() * n);

describe('L1 · G-Counter and PN-Counter', () => {
  it('a G-Counter counts increments per node and sums them', () => {
    const a = new GCounter('a');
    a.increment();
    a.increment(4);
    expect(a.value()).toBe(5);
    expect(a.state()).toEqual({ a: 5 });
    expect(() => a.increment(-1)).toThrow(RangeError);
    expect(() => a.increment(1.5)).toThrow(RangeError);
  });

  it('merge takes the max per node, so merging twice does not double count', () => {
    const a = new GCounter('a');
    const b = new GCounter('b');
    a.increment(3);
    b.increment(2);
    a.merge(b);
    a.merge(b);
    expect(a.value()).toBe(5);
    b.merge(a);
    expect(b.value()).toBe(5);
    expect(a.equals(b)).toBe(true);
  });

  it('a stale copy of my own slot never lowers it', () => {
    const a = new GCounter('a');
    a.increment(1);
    const old = a.clone();
    a.increment(9);
    a.merge(old);
    expect(a.value()).toBe(10);
  });

  it('a PN-Counter supports decrements and merges correctly', () => {
    const a = new PNCounter('a');
    const b = new PNCounter('b');
    a.increment(10);
    b.decrement(3);
    a.decrement(2);
    a.merge(b);
    b.merge(a);
    expect(a.value()).toBe(5);
    expect(b.value()).toBe(5);
    expect(a.equals(b)).toBe(true);
    expect(() => a.decrement(-5)).toThrow(RangeError);
  });

  it('clone is independent', () => {
    const a = new PNCounter('a');
    a.increment(2);
    const c = a.clone();
    c.increment(5);
    expect(a.value()).toBe(2);
    expect(c.value()).toBe(7);
  });
});

describe('L2 · LWW-Register and OR-Set', () => {
  it('the register keeps the value with the highest timestamp', () => {
    const a = new LWWRegister<string>('a');
    const b = new LWWRegister<string>('b');
    expect(a.get()).toBeUndefined();
    a.set('blue', 10);
    b.set('green', 20);
    a.merge(b);
    expect(a.get()).toBe('green');
    expect(a.timestamp()).toBe(20);
    b.merge(a);
    expect(b.get()).toBe('green');
  });

  it('timestamp ties are broken by node id, the same way on every replica', () => {
    const a = new LWWRegister<string>('a');
    const b = new LWWRegister<string>('b');
    a.set('from-a', 5);
    b.set('from-b', 5);
    const x = a.clone();
    x.merge(b);
    const y = b.clone();
    y.merge(a);
    expect(x.get()).toBe('from-b');
    expect(y.get()).toBe('from-b');
  });

  it('a local set with an older timestamp is ignored; the same timestamp overwrites my own value', () => {
    const a = new LWWRegister<number>('a');
    a.set(1, 100);
    a.set(2, 50);
    expect(a.get()).toBe(1);
    a.set(3, 100);
    expect(a.get()).toBe(3);
    expect(() => a.set(4, NaN)).toThrow(RangeError);
  });

  it('OR-Set add, remove, has, values', () => {
    const s = new ORSet('a');
    s.add('milk');
    s.add('eggs');
    s.add('milk');
    expect(s.values()).toEqual(['eggs', 'milk']);
    expect(s.remove('milk')).toBe(true);
    expect(s.remove('milk')).toBe(false);
    expect(s.has('milk')).toBe(false);
    s.add('milk'); // re-adding after a remove works
    expect(s.has('milk')).toBe(true);
  });

  it('OR-Set: a concurrent add wins over a remove', () => {
    const a = new ORSet('a');
    const b = new ORSet('b');
    a.add('milk');
    b.merge(a);
    a.remove('milk'); // a removes the milk it saw...
    b.add('milk'); // ...while b adds milk again concurrently
    a.merge(b);
    b.merge(a);
    expect(a.has('milk')).toBe(true);
    expect(b.values()).toEqual(['milk']);
  });

  it('OR-Set: a remove that observed every add sticks after merging', () => {
    const a = new ORSet('a');
    const b = new ORSet('b');
    a.add('x');
    b.add('x');
    a.merge(b);
    a.remove('x'); // a has seen both adds
    b.merge(a);
    expect(b.has('x')).toBe(false);
    expect(a.equals(b)).toBe(true);
  });
});

describe('L3 · merge laws over random orders', () => {
  function randomCounters(seed: number) {
    const rng = mulberry32(seed);
    const replicas = ['a', 'b', 'c', 'd'].map((id) => new PNCounter(id));
    let expected = 0;
    for (let step = 0; step < 300; step++) {
      const r = replicas[randInt(rng, replicas.length)]!;
      const op = randInt(rng, 3);
      const amount = 1 + randInt(rng, 5);
      if (op === 0) {
        r.increment(amount);
        expected += amount;
      } else if (op === 1) {
        r.decrement(amount);
        expected -= amount;
      } else {
        r.merge(replicas[randInt(rng, replicas.length)]!);
      }
    }
    return { replicas, expected, rng };
  }

  function randomSets(seed: number) {
    const rng = mulberry32(seed);
    const replicas = ['a', 'b', 'c'].map((id) => new ORSet(id));
    const items = ['milk', 'eggs', 'bread', 'rice'];
    for (let step = 0; step < 300; step++) {
      const r = replicas[randInt(rng, replicas.length)]!;
      const op = randInt(rng, 3);
      const item = items[randInt(rng, items.length)]!;
      if (op === 0) r.add(item);
      else if (op === 1) r.remove(item);
      else r.merge(replicas[randInt(rng, replicas.length)]!);
    }
    return { replicas, rng };
  }

  it('mergeAll combines replicas without changing them', () => {
    const a = new GCounter('a');
    const b = new GCounter('b');
    a.increment(2);
    b.increment(3);
    expect(mergeAll([a, b]).value()).toBe(5);
    expect(a.value()).toBe(2);
    expect(() => mergeAll([])).toThrow(RangeError);
  });

  it('PN-Counters obey the laws and converge to the true total, for many seeds', () => {
    for (const seed of [1, 2, 3, 42, 2024]) {
      const { replicas, expected, rng } = randomCounters(seed);
      expect(checkMergeLaws(replicas, rng, 30)).toEqual({
        commutative: true,
        associative: true,
        idempotent: true,
        convergent: true,
      });
      expect(mergeAll(replicas).value()).toBe(expected);
    }
  });

  it('OR-Sets obey the laws and every replica converges after gossip', () => {
    for (const seed of [7, 8, 9]) {
      const { replicas, rng } = randomSets(seed);
      expect(checkMergeLaws(replicas, rng, 30)).toEqual({
        commutative: true,
        associative: true,
        idempotent: true,
        convergent: true,
      });
      const everything = mergeAll(replicas);
      for (const r of replicas) r.merge(everything);
      for (const r of replicas) {
        expect(r.equals(replicas[0]!)).toBe(true);
        expect(r.values()).toEqual(everything.values());
      }
    }
  });

  it('LWW-Registers obey the laws', () => {
    const rng = mulberry32(99);
    const regs = ['a', 'b', 'c', 'd'].map((id) => new LWWRegister<number>(id));
    regs.forEach((r, i) => r.set(i, randInt(rng, 3))); // timestamps collide on purpose
    expect(checkMergeLaws(regs, rng, 40)).toEqual({ commutative: true, associative: true, idempotent: true, convergent: true });
  });

  it('detects a merge that is not idempotent (summing instead of max)', () => {
    class SumCounter implements Mergeable<SumCounter> {
      constructor(public n: number) {}
      merge(o: SumCounter) {
        this.n += o.n;
      }
      clone() {
        return new SumCounter(this.n);
      }
      equals(o: SumCounter) {
        return this.n === o.n;
      }
    }
    const report = checkMergeLaws([new SumCounter(1), new SumCounter(2), new SumCounter(5)], mulberry32(1), 20);
    expect(report.idempotent).toBe(false);
    expect(report.commutative).toBe(true);
  });

  it('detects a merge that depends on order (take the other side)', () => {
    class TakeOther implements Mergeable<TakeOther> {
      constructor(public v: string) {}
      merge(o: TakeOther) {
        this.v = o.v;
      }
      clone() {
        return new TakeOther(this.v);
      }
      equals(o: TakeOther) {
        return this.v === o.v;
      }
    }
    const report = checkMergeLaws([new TakeOther('x'), new TakeOther('y'), new TakeOther('z')], mulberry32(3), 30);
    expect(report.commutative).toBe(false);
    expect(report.convergent).toBe(false);
  });
});
