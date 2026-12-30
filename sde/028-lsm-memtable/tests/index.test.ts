import { describe, it, expect } from 'vitest';
import { LSMTree } from '../src/index';

const pad = (i: number) => String(i).padStart(5, '0');

describe('L1 · memtable, flush, newest wins', () => {
  it('reads from the memtable before anything is flushed', () => {
    const t = new LSMTree({ memtableLimit: 10 });
    t.put('b', '2');
    t.put('a', '1');
    expect(t.get('a')).toBe('1');
    expect(t.get('zzz')).toBeUndefined();
    expect(t.memtableSize).toBe(2);
    expect(t.runCount).toBe(0);
  });

  it('flushes automatically at the limit into a sorted run', () => {
    const t = new LSMTree({ memtableLimit: 3 });
    t.put('c', '3');
    t.put('a', '1');
    t.put('b', '2');
    expect(t.runCount).toBe(1);
    expect(t.memtableSize).toBe(0);
    expect(t.runs()[0]).toEqual([['a', '1'], ['b', '2'], ['c', '3']]);
    expect(t.get('b')).toBe('2');
  });

  it('the newest value wins across runs and the memtable', () => {
    const t = new LSMTree({ memtableLimit: 100 });
    t.put('a', 'v1');
    t.flush();
    t.put('a', 'v2');
    t.put('b', 'only-in-run-2');
    t.flush();
    expect(t.runCount).toBe(2);
    expect(t.runs()[0]).toEqual([['a', 'v2'], ['b', 'only-in-run-2']]); // newest run first
    expect(t.get('a')).toBe('v2');
    t.put('a', 'v3');
    expect(t.get('a')).toBe('v3');
  });

  it('overwrites in the memtable count once, and flushing an empty memtable does nothing', () => {
    const t = new LSMTree({ memtableLimit: 3 });
    t.put('a', '1');
    t.put('a', '2');
    t.put('a', '3');
    expect(t.memtableSize).toBe(1);
    expect(t.runCount).toBe(0);
    t.flush();
    t.flush();
    expect(t.runCount).toBe(1);
    expect(t.runs()[0]).toEqual([['a', '3']]);
  });

  it('rejects an invalid memtable limit', () => {
    expect(() => new LSMTree({ memtableLimit: 0 })).toThrow(RangeError);
  });
});

describe('L2 · tombstones and range scans', () => {
  it('delete writes a tombstone that hides older values', () => {
    const t = new LSMTree({ memtableLimit: 100 });
    t.put('a', '1');
    t.flush();
    t.delete('a');
    expect(t.get('a')).toBeUndefined();
    t.flush();
    expect(t.runs()[0]).toEqual([['a', null]]);
    expect(t.get('a')).toBeUndefined();
  });

  it('a put after a delete brings the key back', () => {
    const t = new LSMTree({ memtableLimit: 100 });
    t.put('a', '1');
    t.delete('a');
    t.flush();
    t.put('a', '2');
    expect(t.get('a')).toBe('2');
  });

  it('scan merges the memtable and all runs in key order, newest wins', () => {
    const t = new LSMTree({ memtableLimit: 100 });
    t.put('a', 'old');
    t.put('c', 'c1');
    t.put('e', 'e1');
    t.flush();
    t.put('b', 'b2');
    t.put('c', 'c2');
    t.flush();
    t.put('d', 'd3');
    t.put('a', 'new');
    expect(t.scan('a', 'z')).toEqual([
      ['a', 'new'],
      ['b', 'b2'],
      ['c', 'c2'],
      ['d', 'd3'],
      ['e', 'e1'],
    ]);
  });

  it('scan is [start, end) and skips deleted keys', () => {
    const t = new LSMTree({ memtableLimit: 100 });
    for (const k of ['a', 'b', 'c', 'd']) t.put(k, k.toUpperCase());
    t.flush();
    t.delete('b');
    expect(t.scan('a', 'd')).toEqual([['a', 'A'], ['c', 'C']]);
    expect(t.scan('b', 'c')).toEqual([]);
    expect(t.scan('d', 'a')).toEqual([]);
  });
});

describe('L3 · compaction and bloom filters', () => {
  it('compaction merges all runs into one and drops shadowed values and tombstones', () => {
    const t = new LSMTree({ memtableLimit: 100 });
    t.put('a', '1');
    t.put('b', '1');
    t.put('c', '1');
    t.flush();
    t.put('a', '2');
    t.delete('b');
    t.flush();
    t.compact();
    expect(t.runCount).toBe(1);
    expect(t.runs()[0]).toEqual([['a', '2'], ['c', '1']]);
    expect(t.get('a')).toBe('2');
    expect(t.get('b')).toBeUndefined();
  });

  it('compaction of only tombstones leaves no runs, and does not touch the memtable', () => {
    const t = new LSMTree({ memtableLimit: 100 });
    t.put('a', '1');
    t.flush();
    t.delete('a');
    t.flush();
    t.put('m', 'in-memtable');
    t.compact();
    expect(t.runCount).toBe(0);
    expect(t.memtableSize).toBe(1);
    expect(t.get('m')).toBe('in-memtable');
  });

  it('bloom filters skip most runs for missing keys', () => {
    const t = new LSMTree({ memtableLimit: 50 });
    for (let i = 0; i < 1000; i++) t.put(`key-${pad(i)}`, String(i)); // 20 runs
    expect(t.runCount).toBe(20);
    for (let i = 0; i < 1000; i++) expect(t.get(`miss-${pad(i)}`)).toBeUndefined();
    const { runSearches, bloomSkips } = t.stats();
    expect(runSearches + bloomSkips).toBe(20_000); // every run was either skipped or searched
    expect(runSearches).toBeLessThan(1000); // ~1% false positives expected at 10 bits per key
  });

  it('bloom filters never hide a key that is present', () => {
    const t = new LSMTree({ memtableLimit: 50 });
    for (let i = 0; i < 500; i++) t.put(`key-${pad(i)}`, String(i));
    for (let i = 0; i < 500; i++) expect(t.get(`key-${pad(i)}`)).toBe(String(i));
  });

  it('a memtable hit does not search any run', () => {
    const t = new LSMTree({ memtableLimit: 100 });
    t.put('a', '1');
    t.flush();
    t.put('a', '2');
    t.get('a');
    expect(t.stats()).toEqual({ runSearches: 0, bloomSkips: 0 });
  });
});
