import { describe, it, expect } from 'vitest';
import { MVCCStore, WriteConflictError } from '../src/index';

describe('L1 · versioned writes and reads at a version', () => {
  it('every write creates the next version, starting at 1', () => {
    const db = new MVCCStore();
    expect(db.currentVersion).toBe(0);
    expect(db.put('a', 'x')).toBe(1);
    expect(db.put('b', 'y')).toBe(2);
    expect(db.put('a', 'z')).toBe(3);
    expect(db.currentVersion).toBe(3);
  });

  it('reads the latest value, or the value as of an older version', () => {
    const db = new MVCCStore();
    db.put('a', 'v1'); // 1
    db.put('b', 'other'); // 2
    db.put('a', 'v3'); // 3
    expect(db.get('a')).toBe('v3');
    expect(db.get('a', 0)).toBeUndefined();
    expect(db.get('a', 1)).toBe('v1');
    expect(db.get('a', 2)).toBe('v1');
    expect(db.get('a', 3)).toBe('v3');
    expect(db.get('nope')).toBeUndefined();
  });

  it('delete writes a tombstone version; older versions still read the old value', () => {
    const db = new MVCCStore();
    db.put('a', 'x'); // 1
    expect(db.delete('a')).toBe(2);
    expect(db.get('a')).toBeUndefined();
    expect(db.get('a', 1)).toBe('x');
    db.put('a', 'back'); // 3
    expect(db.get('a')).toBe('back');
  });

  it('history lists every version oldest first, with undefined for deletes', () => {
    const db = new MVCCStore();
    db.put('a', 'x');
    db.put('b', 'q');
    db.delete('a');
    expect(db.history('a')).toEqual([
      { version: 1, value: 'x' },
      { version: 3, value: undefined },
    ]);
    expect(db.history('zzz')).toEqual([]);
  });

  it('rejects versions outside 0..currentVersion', () => {
    const db = new MVCCStore();
    db.put('a', 'x');
    expect(() => db.get('a', 2)).toThrow(RangeError);
    expect(() => db.get('a', -1)).toThrow(RangeError);
  });
});

describe('L2 · snapshot transactions, first committer wins', () => {
  it('a transaction reads from its snapshot, not later commits', () => {
    const db = new MVCCStore();
    db.put('a', '1');
    const tx = db.begin();
    expect(tx.snapshotVersion).toBe(1);
    db.put('a', '2');
    db.put('b', 'new');
    expect(tx.get('a')).toBe('1');
    expect(tx.get('b')).toBeUndefined();
  });

  it('a transaction sees its own writes and deletes; others do not until commit', () => {
    const db = new MVCCStore();
    db.put('a', '1');
    const tx = db.begin();
    tx.put('a', '2');
    tx.put('c', '3');
    tx.delete('a');
    expect(tx.get('a')).toBeUndefined();
    expect(tx.get('c')).toBe('3');
    expect(db.get('a')).toBe('1');
    expect(db.get('c')).toBeUndefined();
  });

  it('commit applies all writes at one new version', () => {
    const db = new MVCCStore();
    db.put('x', '0'); // 1
    const tx = db.begin();
    tx.put('a', '1');
    tx.put('b', '2');
    expect(tx.commit()).toBe(2);
    expect(tx.status).toBe('committed');
    expect(db.currentVersion).toBe(2);
    expect(db.get('a', 1)).toBeUndefined();
    expect(db.get('a', 2)).toBe('1');
    expect(db.get('b', 2)).toBe('2');
  });

  it('when two transactions write the same key, the first committer wins', () => {
    const db = new MVCCStore();
    db.put('balance', '100');
    const t1 = db.begin();
    const t2 = db.begin();
    t1.put('balance', '150');
    t2.put('balance', '80');
    t2.put('other', 'x');
    t1.commit();
    expect(() => t2.commit()).toThrow(WriteConflictError);
    expect(t2.status).toBe('aborted');
    expect(db.get('balance')).toBe('150');
    expect(db.get('other')).toBeUndefined(); // none of t2's writes were applied
  });

  it('a plain put after begin also conflicts; different keys do not', () => {
    const db = new MVCCStore();
    db.put('a', '1');
    const t1 = db.begin();
    const t2 = db.begin();
    t1.put('a', '2');
    t2.put('b', '2');
    db.put('a', 'outside');
    expect(() => t1.commit()).toThrow(WriteConflictError);
    expect(() => t2.commit()).not.toThrow();
    expect(db.get('b')).toBe('2');
  });

  it('rollback discards writes, and a finished transaction cannot be used', () => {
    const db = new MVCCStore();
    const tx = db.begin();
    tx.put('a', '1');
    tx.rollback();
    expect(tx.status).toBe('aborted');
    expect(db.get('a')).toBeUndefined();
    expect(() => tx.get('a')).toThrow(/not active/);
    expect(() => tx.commit()).toThrow(/not active/);
  });

  it('a read-only commit returns the snapshot version and creates no version', () => {
    const db = new MVCCStore();
    db.put('a', '1');
    const tx = db.begin();
    tx.get('a');
    expect(tx.commit()).toBe(1);
    expect(db.currentVersion).toBe(1);
  });
});

describe('L3 · garbage collection of old versions', () => {
  it('with no open transactions, keeps only the latest version of each key', () => {
    const db = new MVCCStore();
    db.put('a', '1');
    db.put('a', '2');
    db.put('a', '3');
    db.put('b', 'x');
    expect(db.gc()).toBe(2);
    expect(db.history('a')).toEqual([{ version: 3, value: '3' }]);
    expect(db.get('a')).toBe('3');
    expect(db.get('b')).toBe('x');
    expect(db.gc()).toBe(0);
  });

  it('removes deleted keys completely', () => {
    const db = new MVCCStore();
    db.put('a', '1');
    db.delete('a');
    expect(db.gc()).toBe(2);
    expect(db.history('a')).toEqual([]);
    expect(db.get('a')).toBeUndefined();
  });

  it('keeps the versions the oldest open transaction can still see', () => {
    const db = new MVCCStore();
    db.put('a', 'old'); // 1
    const reader = db.begin(); // snapshot 1
    db.put('a', 'mid'); // 2
    db.put('a', 'new'); // 3
    expect(db.gc()).toBe(0); // 'old' is visible to reader; 'mid' and 'new' are newer
    expect(reader.get('a')).toBe('old');
    reader.commit();
    expect(db.gc()).toBe(2);
    expect(db.history('a')).toEqual([{ version: 3, value: 'new' }]);
  });

  it('drops versions hidden behind the oldest snapshot', () => {
    const db = new MVCCStore();
    db.put('a', 'v1'); // 1
    db.put('a', 'v2'); // 2
    const reader = db.begin(); // snapshot 2
    db.put('a', 'v3'); // 3
    expect(db.gc()).toBe(1); // v1 is hidden by v2 for every reader
    expect(reader.get('a')).toBe('v2');
    expect(db.history('a').map((v) => v.version)).toEqual([2, 3]);
  });

  it('reading below the collected horizon throws RangeError', () => {
    const db = new MVCCStore();
    db.put('a', '1');
    db.put('a', '2');
    db.gc();
    expect(() => db.get('a', 1)).toThrow(/garbage collected/);
    expect(db.get('a', 2)).toBe('2');
  });
});
