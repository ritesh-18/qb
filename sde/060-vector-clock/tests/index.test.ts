import { describe, it, expect } from 'vitest';
import { increment, merge, compare, Replica, prune } from '../src/index';

const sorted = (xs: string[][]) => xs.map((x) => [...x].sort().join(',')).sort();

describe('L1 · increment, merge, compare', () => {
  it('increment returns a new clock and leaves the input alone', () => {
    const c0 = {};
    const c1 = increment(c0, 'A');
    const c2 = increment(c1, 'A');
    expect(c0).toEqual({});
    expect(c1).toEqual({ A: 1 });
    expect(c2).toEqual({ A: 2 });
    expect(increment(c2, 'B')).toEqual({ A: 2, B: 1 });
    expect(() => increment({}, '')).toThrow(/required/);
  });

  it('merge takes the element-wise maximum', () => {
    const a = { A: 3, B: 1 };
    const b = { B: 4, C: 2 };
    expect(merge(a, b)).toEqual({ A: 3, B: 4, C: 2 });
    expect(a).toEqual({ A: 3, B: 1 });
  });

  it('compare detects before, after and equal', () => {
    expect(compare({ A: 1 }, { A: 2 })).toBe('before');
    expect(compare({ A: 2, B: 1 }, { A: 1 })).toBe('after');
    expect(compare({ A: 1, B: 2 }, { A: 1, B: 2 })).toBe('equal');
    expect(compare({}, {})).toBe('equal');
  });

  it('compare detects concurrent updates', () => {
    expect(compare({ A: 2, B: 1 }, { A: 1, B: 2 })).toBe('concurrent');
    expect(compare({ A: 1 }, { B: 1 })).toBe('concurrent');
  });

  it('missing entries count as zero', () => {
    expect(compare({ A: 1 }, { A: 1, B: 0 })).toBe('equal');
    expect(compare({}, { B: 1 })).toBe('before');
  });

  it('a message round trip establishes happened-before', () => {
    let a = increment({}, 'A'); // A does something
    let b = merge(increment({}, 'B'), a); // B receives A's message...
    b = increment(b, 'B'); // ...and acts on it
    expect(compare(a, b)).toBe('before');
    a = increment(a, 'A'); // A acts again without hearing from B
    expect(compare(a, b)).toBe('concurrent');
  });
});

describe('L2 · concurrent updates in a replicated KV', () => {
  it('a write with the latest context replaces the old value', () => {
    const r = new Replica<string>('A');
    r.put('k', 'v1');
    const ctx = r.get('k')!.context;
    r.put('k', 'v2', ctx);
    expect(r.get('k')).toEqual({ values: ['v2'], context: { A: 2 } });
    expect(r.get('missing')).toBeUndefined();
  });

  it('the shopping cart: concurrent writes on two replicas become siblings', () => {
    const a = new Replica<string[]>('A');
    const b = new Replica<string[]>('B');
    a.put('cart', ['milk']);
    a.sync(b);
    const ctx = b.get('cart')!.context;
    expect(ctx).toEqual({ A: 1 });
    a.put('cart', ['milk', 'eggs'], ctx);
    b.put('cart', ['milk', 'bread'], ctx);
    a.sync(b);
    for (const r of [a, b]) {
      const got = r.get('cart')!;
      expect(sorted(got.values)).toEqual(['bread,milk', 'eggs,milk']);
      expect(got.context).toEqual({ A: 2, B: 1 });
    }
  });

  it('a blind write (no context) does not overwrite a version it has not seen', () => {
    const a = new Replica<string>('A');
    const b = new Replica<string>('B');
    b.put('k', 'from-b');
    a.sync(b);
    a.put('k', 'blind'); // a did not read first
    expect(a.get('k')!.values.sort()).toEqual(['blind', 'from-b']);
  });

  it('sync keeps only the newest version when one dominates', () => {
    const a = new Replica<string>('A');
    const b = new Replica<string>('B');
    a.put('k', 'old');
    a.sync(b);
    b.put('k', 'new', b.get('k')!.context);
    a.sync(b);
    expect(a.get('k')!.values).toEqual(['new']);
    expect(a.versions('k')).toEqual([{ value: 'new', clock: { A: 1, B: 1 } }]);
  });

  it('sync is idempotent and works in both directions', () => {
    const a = new Replica<number>('A');
    const b = new Replica<number>('B');
    a.put('x', 1);
    b.put('y', 2);
    b.sync(a);
    b.sync(a);
    a.sync(b);
    expect(a.keys()).toEqual(['x', 'y']);
    expect(b.versions('x')).toEqual(a.versions('x'));
    expect(b.versions('y')).toHaveLength(1);
  });
});

describe('L3 · sibling resolution and pruning', () => {
  it('resolve merges siblings into one version that supersedes them', () => {
    const a = new Replica<string[]>('A');
    const b = new Replica<string[]>('B');
    a.put('cart', ['milk']);
    a.sync(b);
    const ctx = a.get('cart')!.context;
    a.put('cart', ['milk', 'eggs'], ctx);
    b.put('cart', ['milk', 'bread'], ctx);
    a.sync(b);
    const clock = a.resolve('cart', (carts) => [...new Set(carts.flat())].sort());
    expect(clock).toEqual({ A: 3, B: 1 });
    expect(a.get('cart')!.values).toEqual([['bread', 'eggs', 'milk']]);
    a.sync(b);
    expect(b.get('cart')!.values).toEqual([['bread', 'eggs', 'milk']]);
  });

  it('resolve on a missing key throws', () => {
    const r = new Replica<number>('A');
    expect(() => r.resolve('nope', (v) => v[0]!)).toThrow(/no value/);
  });

  it('a write that arrives during resolution survives as a sibling', () => {
    const a = new Replica<string>('A');
    const b = new Replica<string>('B');
    a.put('k', 'a1');
    b.put('k', 'b1');
    a.sync(b);
    b.put('k', 'b2', b.get('k')!.context); // b moves on
    a.resolve('k', (vals) => vals.sort().join('+')); // a resolves what it had
    a.sync(b);
    expect(a.get('k')!.values.sort()).toEqual(['a1+b1', 'b2']);
  });

  it('prune drops the least recently updated entries', () => {
    const clock = { a: 1, b: 2, c: 3 };
    expect(prune(clock, { a: 100, b: 50, c: 200 }, 2)).toEqual({ a: 1, c: 3 });
    expect(prune(clock, { a: 100, b: 50, c: 200 }, 5)).toEqual(clock);
    expect(prune(clock, {}, 1)).toEqual({ c: 3 }); // ties broken by node id
    expect(() => prune(clock, {}, 0)).toThrow(RangeError);
  });

  it('pruning can turn a causal order into a false conflict', () => {
    const older = { a: 2, b: 1 };
    const newer = { a: 2, b: 1, c: 1 };
    expect(compare(older, newer)).toBe('before');
    const pruned = prune(newer, { a: 10, b: 20, c: 30 }, 2);
    expect(pruned).toEqual({ b: 1, c: 1 });
    expect(compare(older, pruned)).toBe('concurrent');
  });
});
