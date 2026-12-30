import { describe, it, expect } from 'vitest';
import {
  RoundRobin,
  SmoothWeightedRoundRobin,
  LeastConnections,
  HealthAwareBalancer,
  NoServersError,
} from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => { t += ms; } };
}

const picks = (b: { pick(): string }, n: number) => Array.from({ length: n }, () => b.pick());
const countOf = (arr: string[], id: string) => arr.filter((x) => x === id).length;

describe('L1 · round robin', () => {
  it('cycles through servers in order', () => {
    const rr = new RoundRobin(['a', 'b', 'c']);
    expect(picks(rr, 7)).toEqual(['a', 'b', 'c', 'a', 'b', 'c', 'a']);
  });

  it('removing a server keeps the rotation going without skipping or repeating', () => {
    const rr = new RoundRobin(['a', 'b', 'c']);
    expect(picks(rr, 2)).toEqual(['a', 'b']);
    expect(rr.remove('a')).toBe(true);
    expect(picks(rr, 3)).toEqual(['c', 'b', 'c']);
    expect(rr.remove('zzz')).toBe(false);
  });

  it('removing the last position wraps correctly', () => {
    const rr = new RoundRobin(['a', 'b', 'c']);
    picks(rr, 2); // next is c
    rr.remove('c');
    expect(picks(rr, 2)).toEqual(['a', 'b']);
  });

  it('add joins the rotation; duplicates are rejected', () => {
    const rr = new RoundRobin(['a']);
    rr.add('b');
    expect(picks(rr, 4)).toEqual(['a', 'b', 'a', 'b']);
    expect(() => rr.add('a')).toThrow(/exists/);
    expect(() => new RoundRobin(['x', 'x'])).toThrow(/duplicate/);
    expect(rr.servers()).toEqual(['a', 'b']);
  });

  it('throws NoServersError when empty', () => {
    const rr = new RoundRobin([]);
    expect(() => rr.pick()).toThrow(NoServersError);
  });
});

describe('L2 · smooth weighted round robin and least connections', () => {
  it('produces the nginx smooth sequence for 5:1:1', () => {
    const b = new SmoothWeightedRoundRobin([
      { id: 'a', weight: 5 },
      { id: 'b', weight: 1 },
      { id: 'c', weight: 1 },
    ]);
    expect(picks(b, 7)).toEqual(['a', 'a', 'b', 'a', 'c', 'a', 'a']);
    expect(picks(b, 7)).toEqual(['a', 'a', 'b', 'a', 'c', 'a', 'a']); // periodic
  });

  it('distributes exactly by weight over a full cycle, without bursts', () => {
    const b = new SmoothWeightedRoundRobin([
      { id: 'a', weight: 3 },
      { id: 'b', weight: 2 },
      { id: 'off', weight: 0 },
    ]);
    const seq = picks(b, 10);
    expect(countOf(seq, 'a')).toBe(6);
    expect(countOf(seq, 'b')).toBe(4);
    expect(countOf(seq, 'off')).toBe(0);
    expect(seq.join('')).not.toContain('aaa');
  });

  it('weighted balancer validates input', () => {
    expect(() => new SmoothWeightedRoundRobin([{ id: 'a', weight: -1 }])).toThrow(RangeError);
    expect(() => new SmoothWeightedRoundRobin([{ id: 'a', weight: 0 }]).pick()).toThrow(NoServersError);
  });

  it('least connections picks the server with fewest active requests', () => {
    const lc = new LeastConnections(['a', 'b', 'c']);
    const l1 = lc.acquire();
    const l2 = lc.acquire();
    const l3 = lc.acquire();
    expect([l1.id, l2.id, l3.id]).toEqual(['a', 'b', 'c']);
    l2.release();
    expect(lc.acquire().id).toBe('b');
    expect(lc.connections('a')).toBe(1);
    expect(lc.connections('b')).toBe(1);
  });

  it('release is idempotent', () => {
    const lc = new LeastConnections(['a', 'b']);
    const l = lc.acquire();
    l.release();
    l.release();
    expect(lc.connections('a')).toBe(0);
    expect(() => new LeastConnections([]).acquire()).toThrow(NoServersError);
  });
});

describe('L3 · health-aware: passive ejection and slow start', () => {
  it('ejects a server after consecutive failures and brings it back after ejectMs', () => {
    const clock = fakeClock();
    const lb = new HealthAwareBalancer({
      servers: [
        { id: 'a', weight: 1 },
        { id: 'b', weight: 1 },
      ],
      failureThreshold: 3,
      ejectMs: 1000,
      now: clock.now,
    });
    lb.reportFailure('b');
    lb.reportFailure('b');
    expect(lb.isEjected('b')).toBe(false);
    lb.reportFailure('b');
    expect(lb.isEjected('b')).toBe(true);
    expect(picks(lb, 4)).toEqual(['a', 'a', 'a', 'a']);
    clock.advance(1000);
    expect(lb.isEjected('b')).toBe(false);
    expect(countOf(picks(lb, 4), 'b')).toBe(2);
  });

  it('a success resets the failure streak', () => {
    const clock = fakeClock();
    const lb = new HealthAwareBalancer({ servers: [{ id: 'a', weight: 1 }], failureThreshold: 2, now: clock.now });
    lb.reportFailure('a');
    lb.reportSuccess('a');
    lb.reportFailure('a');
    expect(lb.isEjected('a')).toBe(false);
    lb.reportFailure('a');
    expect(lb.isEjected('a')).toBe(true);
  });

  it('slow start ramps traffic from 10% to full weight', () => {
    const clock = fakeClock();
    const lb = new HealthAwareBalancer({
      servers: [
        { id: 'a', weight: 10 },
        { id: 'b', weight: 10 },
      ],
      failureThreshold: 1,
      ejectMs: 1000,
      slowStartMs: 1000,
      now: clock.now,
    });
    lb.reportFailure('b');
    expect(lb.effectiveWeight('b')).toBe(0);
    picks(lb, 5);
    clock.advance(1000); // back, at the start of slow start
    expect(lb.effectiveWeight('b')).toBe(1);
    expect(countOf(picks(lb, 11), 'b')).toBe(1);
    clock.advance(500);
    expect(lb.effectiveWeight('b')).toBe(5);
    expect(countOf(picks(lb, 15), 'b')).toBe(5);
    clock.advance(500);
    expect(lb.effectiveWeight('b')).toBe(10);
    expect(countOf(picks(lb, 20), 'b')).toBe(10);
  });

  it('enters panic mode when every server is ejected', () => {
    const clock = fakeClock();
    const lb = new HealthAwareBalancer({
      servers: [
        { id: 'a', weight: 1 },
        { id: 'b', weight: 1 },
      ],
      failureThreshold: 1,
      now: clock.now,
    });
    lb.reportFailure('a');
    lb.reportFailure('b');
    expect(lb.isEjected('a') && lb.isEjected('b')).toBe(true);
    expect(picks(lb, 4).sort()).toEqual(['a', 'a', 'b', 'b']);
  });

  it('failures while ejected do not extend the ejection; unknown ids throw', () => {
    const clock = fakeClock();
    const lb = new HealthAwareBalancer({ servers: [{ id: 'a', weight: 1 }], failureThreshold: 1, ejectMs: 100, now: clock.now });
    lb.reportFailure('a');
    clock.advance(50);
    lb.reportFailure('a');
    clock.advance(50);
    expect(lb.isEjected('a')).toBe(false);
    expect(() => lb.reportFailure('nope')).toThrow(/unknown/);
  });
});
