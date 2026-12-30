import { describe, it, expect } from 'vitest';
import { KVStore, TransactionError } from '../src/index';

describe('L1 · set, get, delete, count', () => {
  it('stores and overwrites values', () => {
    const db = new KVStore();
    db.set('a', '10');
    expect(db.get('a')).toBe('10');
    db.set('a', '20');
    expect(db.get('a')).toBe('20');
    expect(db.get('missing')).toBeUndefined();
  });

  it('delete reports whether the key existed', () => {
    const db = new KVStore();
    db.set('a', '1');
    expect(db.delete('a')).toBe(true);
    expect(db.delete('a')).toBe(false);
    expect(db.get('a')).toBeUndefined();
  });

  it('count returns how many keys hold a value', () => {
    const db = new KVStore();
    db.set('a', '10');
    db.set('b', '10');
    db.set('c', '20');
    expect(db.count('10')).toBe(2);
    expect(db.count('20')).toBe(1);
    expect(db.count('30')).toBe(0);
  });

  it('count follows overwrites and deletes', () => {
    const db = new KVStore();
    db.set('a', '10');
    db.set('b', '10');
    db.set('a', '20'); // a moves from 10 to 20
    db.set('b', '10'); // same value again: no double count
    expect(db.count('10')).toBe(1);
    expect(db.count('20')).toBe(1);
    db.delete('b');
    expect(db.count('10')).toBe(0);
  });
});

describe('L2 · nested transactions', () => {
  it('rollback undoes everything since begin', () => {
    const db = new KVStore();
    db.set('a', '1');
    db.begin();
    db.set('a', '2');
    db.set('b', '3');
    db.delete('a');
    db.set('a', '4');
    db.rollback();
    expect(db.get('a')).toBe('1');
    expect(db.get('b')).toBeUndefined();
    expect(db.depth).toBe(0);
  });

  it('rollback only undoes the innermost transaction', () => {
    const db = new KVStore();
    db.begin();
    db.set('a', '10');
    db.begin();
    db.set('a', '20');
    expect(db.depth).toBe(2);
    db.rollback();
    expect(db.get('a')).toBe('10');
    db.rollback();
    expect(db.get('a')).toBeUndefined();
  });

  it('commit merges the inner transaction into the outer one', () => {
    const db = new KVStore();
    db.set('a', '1');
    db.begin();
    db.set('a', '2');
    db.begin();
    db.set('a', '3');
    db.set('b', 'x');
    db.commit();
    expect(db.get('a')).toBe('3');
    expect(db.depth).toBe(1);
    db.rollback(); // undoes both levels' changes
    expect(db.get('a')).toBe('1');
    expect(db.get('b')).toBeUndefined();
  });

  it('commit of the outermost transaction makes changes permanent', () => {
    const db = new KVStore();
    db.begin();
    db.set('a', '1');
    db.commit();
    expect(db.depth).toBe(0);
    expect(db.get('a')).toBe('1');
    expect(() => db.rollback()).toThrow(TransactionError);
  });

  it('rollback and commit without a transaction throw TransactionError', () => {
    const db = new KVStore();
    expect(() => db.rollback()).toThrow(TransactionError);
    expect(() => db.commit()).toThrow(TransactionError);
  });

  it('a rolled-back delete brings the key back', () => {
    const db = new KVStore();
    db.set('a', '1');
    db.begin();
    expect(db.delete('a')).toBe(true);
    expect(db.get('a')).toBeUndefined();
    db.rollback();
    expect(db.get('a')).toBe('1');
  });
});

describe('L3 · O(1) count and snapshot reads', () => {
  it('keeps count correct through nested rollbacks and commits', () => {
    const db = new KVStore();
    db.set('a', '10');
    db.begin();
    db.set('b', '10');
    db.begin();
    db.set('a', '20');
    db.set('c', '10');
    expect(db.count('10')).toBe(2);
    expect(db.count('20')).toBe(1);
    db.rollback();
    expect(db.count('10')).toBe(2);
    expect(db.count('20')).toBe(0);
    db.rollback();
    expect(db.count('10')).toBe(1);
  });

  it('count is O(1): 50k keys and 50k counts finish quickly', () => {
    const db = new KVStore();
    for (let i = 0; i < 50_000; i++) db.set(`k${i}`, i % 2 === 0 ? 'even' : 'odd');
    const start = performance.now();
    let total = 0;
    for (let i = 0; i < 50_000; i++) total += db.count(i % 2 === 0 ? 'even' : 'odd');
    expect(performance.now() - start).toBeLessThan(1500);
    expect(total).toBe(50_000 * 25_000);
  });

  it('a snapshot does not see later writes, deletes or new keys', () => {
    const db = new KVStore();
    db.set('a', '1');
    db.set('b', '2');
    const snap = db.snapshot();
    db.set('a', '100');
    db.delete('b');
    db.set('c', '3');
    expect(snap.get('a')).toBe('1');
    expect(snap.get('b')).toBe('2');
    expect(snap.get('c')).toBeUndefined();
    expect(db.get('a')).toBe('100');
  });

  it('a snapshot taken inside a transaction keeps its view after rollback', () => {
    const db = new KVStore();
    db.set('a', '1');
    db.begin();
    db.set('a', '2');
    const snap = db.snapshot();
    db.rollback();
    expect(db.get('a')).toBe('1');
    expect(snap.get('a')).toBe('2');
  });

  it('snapshots are independent, and a released snapshot cannot be read', () => {
    const db = new KVStore();
    db.set('a', '1');
    const s1 = db.snapshot();
    db.set('a', '2');
    const s2 = db.snapshot();
    db.set('a', '3');
    expect(s1.get('a')).toBe('1');
    expect(s2.get('a')).toBe('2');
    s1.release();
    expect(() => s1.get('a')).toThrow(/released/);
    expect(s2.get('a')).toBe('2');
  });
});
