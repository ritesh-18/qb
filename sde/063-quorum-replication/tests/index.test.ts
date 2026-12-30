import { describe, it, expect } from 'vitest';
import { QuorumStore, QuorumError } from '../src/index';

describe('L1 · quorum reads and writes', () => {
  it('writes and reads back the latest value with increasing versions', () => {
    const s = new QuorumStore({ n: 3, w: 2, r: 2 });
    expect(s.put('user:1', 'Asha')).toBe(1);
    expect(s.put('user:1', 'Asha K')).toBe(2);
    expect(s.get('user:1')).toEqual({ value: 'Asha K', version: 2 });
    expect(s.get('missing')).toBeUndefined();
  });

  it('reports whether R + W > N', () => {
    expect(new QuorumStore({ n: 3, w: 2, r: 2 }).isStrong).toBe(true);
    expect(new QuorumStore({ n: 3, w: 1, r: 1 }).isStrong).toBe(false);
    expect(new QuorumStore({ n: 3, w: 3, r: 1 }).isStrong).toBe(true);
  });

  it('fails a write with too few acks, but keeps the partial write', () => {
    const s = new QuorumStore({ n: 3, w: 2, r: 1 });
    s.down(1);
    s.down(2);
    expect(() => s.put('k', 'v')).toThrow(QuorumError);
    expect(s.peek(0, 'k')).toEqual({ value: 'v', version: 1 });
    expect(s.peek(1, 'k')).toBeUndefined();
  });

  it('fails a read when fewer than R replicas are up', () => {
    const s = new QuorumStore({ n: 3, w: 1, r: 2 });
    s.put('k', 'v');
    s.down(0);
    s.down(2);
    expect(() => s.get('k')).toThrow(QuorumError);
  });

  it('a weak quorum (R + W <= N) can return a stale value', () => {
    const s = new QuorumStore({ n: 3, w: 1, r: 1 });
    s.put('k', 'v1');
    s.down(1);
    s.down(2);
    s.put('k', 'v2');
    s.up(1);
    s.up(2);
    expect(s.get('k', { prefer: [2] })).toEqual({ value: 'v1', version: 1 });
  });

  it('a strong quorum always overlaps the latest write', () => {
    const s = new QuorumStore({ n: 3, w: 2, r: 2 });
    s.put('k', 'v1');
    s.down(2);
    s.put('k', 'v2');
    s.up(2);
    expect(s.get('k', { prefer: [2, 1] })).toEqual({ value: 'v2', version: 2 });
  });

  it('rejects invalid configurations', () => {
    expect(() => new QuorumStore({ n: 0, w: 1, r: 1 })).toThrow(RangeError);
    expect(() => new QuorumStore({ n: 3, w: 4, r: 1 })).toThrow(RangeError);
    expect(() => new QuorumStore({ n: 3, w: 2, r: 0 })).toThrow(RangeError);
  });
});

describe('L2 · read repair', () => {
  it('repairs a stale replica that took part in the read', () => {
    const s = new QuorumStore({ n: 3, w: 2, r: 2 });
    s.put('k', 'v1');
    s.down(2);
    s.put('k', 'v2');
    s.up(2);
    expect(s.peek(2, 'k')?.value).toBe('v1');
    s.get('k', { prefer: [2, 0] });
    expect(s.peek(2, 'k')).toEqual({ value: 'v2', version: 2 });
    expect(s.stats().readRepairs).toBe(1);
  });

  it('repairs a replica that is missing the key entirely', () => {
    const s = new QuorumStore({ n: 3, w: 2, r: 3 });
    s.down(0);
    s.put('k', 'v');
    s.up(0);
    expect(s.get('k')?.value).toBe('v');
    expect(s.peek(0, 'k')?.value).toBe('v');
    expect(s.stats().readRepairs).toBe(1);
  });

  it('does not touch replicas that were not contacted', () => {
    const s = new QuorumStore({ n: 3, w: 2, r: 2 });
    s.down(2);
    s.put('k', 'v');
    s.up(2);
    s.get('k', { prefer: [0, 1] });
    expect(s.peek(2, 'k')).toBeUndefined();
    expect(s.stats().readRepairs).toBe(0);
  });

  it('returns the highest version even if the first replica is stale', () => {
    const s = new QuorumStore({ n: 3, w: 2, r: 3 });
    s.put('k', 'old');
    s.down(0);
    s.put('k', 'new');
    s.up(0);
    expect(s.get('k', { prefer: [0] })).toEqual({ value: 'new', version: 2 });
  });

  it('a second read needs no repair', () => {
    const s = new QuorumStore({ n: 3, w: 1, r: 3 });
    s.down(1);
    s.put('k', 'v');
    s.up(1);
    s.get('k');
    s.get('k');
    expect(s.stats().readRepairs).toBe(1);
  });
});

describe('L3 · sloppy quorum and hinted handoff', () => {
  it('a sloppy quorum accepts a write that a strict one rejects', () => {
    const strict = new QuorumStore({ n: 3, w: 2, r: 1, spares: 2 });
    strict.down(1);
    strict.down(2);
    expect(() => strict.put('k', 'v')).toThrow(QuorumError);

    const sloppy = new QuorumStore({ n: 3, w: 2, r: 1, sloppy: true, spares: 2 });
    sloppy.down(1);
    sloppy.down(2);
    expect(sloppy.put('k', 'v')).toBe(1);
    expect(sloppy.hintsPending()).toBe(2);
  });

  it('hands hints back when the replica recovers', () => {
    const s = new QuorumStore({ n: 3, w: 3, r: 1, sloppy: true, spares: 1 });
    s.down(1);
    s.put('k', 'v');
    expect(s.peek(1, 'k')).toBeUndefined();
    s.up(1);
    expect(s.peek(1, 'k')).toEqual({ value: 'v', version: 1 });
    expect(s.hintsPending()).toBe(0);
    expect(s.stats().hintsDelivered).toBe(1);
  });

  it('a down spare cannot take hints', () => {
    const s = new QuorumStore({ n: 3, w: 3, r: 1, sloppy: true, spares: 2 });
    s.down(3); // first spare
    s.down(1);
    s.down(2);
    expect(() => s.put('k', 'v')).toThrow(QuorumError); // 1 home + 1 spare = 2 acks
    expect(s.hintsPending()).toBe(1);
  });

  it('a late hint never overwrites newer data', () => {
    const s = new QuorumStore({ n: 3, w: 2, r: 1, sloppy: true, spares: 1 });
    s.down(1);
    s.put('k', 'v1'); // hint for replica 1 sits on spare 3
    s.down(3);
    s.up(1);
    s.put('k', 'v2'); // replica 1 gets v2 directly
    s.up(3); // the old hint is delivered now
    expect(s.peek(1, 'k')).toEqual({ value: 'v2', version: 2 });
    expect(s.hintsPending()).toBe(0);
  });

  it('sloppy mode with no spares behaves like a strict quorum', () => {
    const s = new QuorumStore({ n: 3, w: 2, r: 1, sloppy: true });
    s.down(0);
    s.down(1);
    expect(() => s.put('k', 'v')).toThrow(QuorumError);
  });

  it('hints do not count towards read quorums', () => {
    const s = new QuorumStore({ n: 3, w: 2, r: 2, sloppy: true, spares: 2 });
    s.down(1);
    s.down(2);
    s.put('k', 'v');
    expect(() => s.get('k')).toThrow(QuorumError);
  });
});
