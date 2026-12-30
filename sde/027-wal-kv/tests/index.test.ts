import { describe, it, expect } from 'vitest';
import { WalKV, crc32, CorruptSnapshotError, type LogFile } from '../src/index';

// An in-memory "file". Tests edit `data` directly to simulate crashes and disk corruption.
function memFile(initial = ''): LogFile & { data: string } {
  const f = {
    data: initial,
    read: () => f.data,
    append: (s: string) => { f.data += s; },
    write: (s: string) => { f.data = s; },
  };
  return f;
}

const lines = (s: string) => s.split('\n').filter((l) => l !== '').length;

describe('L1 · append and replay', () => {
  it('works as a normal key-value store', () => {
    const db = new WalKV({ log: memFile() });
    db.set('a', '1');
    db.set('b', '2');
    db.set('a', '3');
    expect(db.get('a')).toBe('3');
    expect(db.delete('b')).toBe(true);
    expect(db.delete('b')).toBe(false);
    expect(db.get('b')).toBeUndefined();
    expect(db.size).toBe(1);
  });

  it('appends one newline-terminated entry per successful write', () => {
    const log = memFile();
    const db = new WalKV({ log });
    db.set('a', '1');
    expect(log.data.endsWith('\n')).toBe(true);
    db.set('b', '2');
    db.delete('a');
    db.delete('missing'); // nothing changes, nothing is logged
    expect(lines(log.data)).toBe(3);
  });

  it('rebuilds the same state by replaying the log', () => {
    const log = memFile();
    const db = new WalKV({ log });
    db.set('user:1', 'asha');
    db.set('user:2', 'ravi');
    db.set('user:1', 'asha k');
    db.delete('user:2');
    const reopened = new WalKV({ log });
    expect(reopened.get('user:1')).toBe('asha k');
    expect(reopened.get('user:2')).toBeUndefined();
    expect(reopened.size).toBe(1);
    expect(reopened.recovery.applied).toBe(4);
  });

  it('round-trips awkward values: newlines, quotes, spaces, unicode, empty', () => {
    const log = memFile();
    const db = new WalKV({ log });
    const values = ['line1\nline2', 'say "hi"', '  spaced  ', 'नमस्ते 🚀', ''];
    values.forEach((v, i) => db.set(`k${i}`, v));
    const reopened = new WalKV({ log });
    values.forEach((v, i) => expect(reopened.get(`k${i}`)).toBe(v));
  });

  it('an empty log opens an empty store', () => {
    const db = new WalKV({ log: memFile() });
    expect(db.size).toBe(0);
    expect(db.recovery.applied).toBe(0);
  });
});

describe('L2 · checksums and torn tails', () => {
  it('crc32 matches the standard check value', () => {
    expect(crc32('123456789')).toBe(0xcbf43926);
    expect(crc32('')).toBe(0);
    expect(crc32('a')).not.toBe(crc32('b'));
  });

  it('ignores a torn final entry and cuts it off the log', () => {
    const log = memFile();
    const db = new WalKV({ log });
    db.set('a', '1');
    db.set('b', 'some longer value');
    const good = log.data;
    log.data = log.data.slice(0, -5); // crash in the middle of the last write
    const reopened = new WalKV({ log });
    expect(reopened.get('a')).toBe('1');
    expect(reopened.get('b')).toBeUndefined();
    expect(reopened.recovery.applied).toBe(1);
    expect(reopened.recovery.truncatedChars).toBeGreaterThan(0);
    expect(good.startsWith(log.data)).toBe(true);
    expect(lines(log.data)).toBe(1);
  });

  it('new writes after recovery are readable on the next restart', () => {
    const log = memFile();
    const db = new WalKV({ log });
    db.set('a', '1');
    db.set('b', '2');
    log.data = log.data.slice(0, -3);
    const r1 = new WalKV({ log });
    r1.set('c', '3');
    const r2 = new WalKV({ log });
    expect(r2.get('a')).toBe('1');
    expect(r2.get('c')).toBe('3');
    expect(r2.recovery.truncatedChars).toBe(0);
  });

  it('detects a flipped character with the checksum', () => {
    const log = memFile();
    const db = new WalKV({ log });
    db.set('a', '1');
    db.set('b', 'AAAAAAAA');
    log.data = log.data.replace('AAAAAAAA', 'AAAABAAA'); // still valid JSON, wrong bytes
    const reopened = new WalKV({ log });
    expect(reopened.get('a')).toBe('1');
    expect(reopened.get('b')).toBeUndefined();
  });

  it('stops at the first bad entry, discarding everything after it', () => {
    const log = memFile();
    const db = new WalKV({ log });
    db.set('a', '1');
    db.set('b', 'ZZZZZZZZ');
    db.set('c', '3');
    log.data = log.data.replace('ZZZZZZZZ', 'ZZZZYZZZ');
    const reopened = new WalKV({ log });
    expect(reopened.get('a')).toBe('1');
    expect(reopened.get('c')).toBeUndefined();
    expect(reopened.recovery.applied).toBe(1);
  });

  it('a clean log is left untouched', () => {
    const log = memFile();
    const db = new WalKV({ log });
    db.set('a', '1');
    const before = log.data;
    const reopened = new WalKV({ log });
    expect(reopened.recovery.truncatedChars).toBe(0);
    expect(log.data).toBe(before);
  });
});

describe('L3 · snapshots and log compaction', () => {
  it('checkpoint saves a snapshot and empties the log', () => {
    const log = memFile();
    const snapshot = memFile();
    const db = new WalKV({ log, snapshot });
    db.set('a', '1');
    db.set('b', '2');
    db.checkpoint();
    expect(log.data).toBe('');
    expect(snapshot.data).not.toBe('');
    const reopened = new WalKV({ log, snapshot });
    expect(reopened.get('a')).toBe('1');
    expect(reopened.get('b')).toBe('2');
    expect(reopened.recovery.applied).toBe(0);
  });

  it('recovers from snapshot plus the log written after it', () => {
    const log = memFile();
    const snapshot = memFile();
    const db = new WalKV({ log, snapshot });
    db.set('a', '1');
    db.set('b', '2');
    db.checkpoint();
    db.set('a', '10');
    db.delete('b');
    db.set('c', '3');
    const reopened = new WalKV({ log, snapshot });
    expect(reopened.get('a')).toBe('10');
    expect(reopened.get('b')).toBeUndefined();
    expect(reopened.get('c')).toBe('3');
    expect(reopened.recovery.applied).toBe(3);
  });

  it('a crash between writing the snapshot and truncating the log is harmless', () => {
    const log = memFile();
    const snapshot = memFile();
    const db = new WalKV({ log, snapshot });
    db.set('a', '1');
    db.delete('a');
    db.set('b', '2');
    const oldLog = log.data;
    db.checkpoint();
    log.data = oldLog; // pretend the truncate never happened
    const reopened = new WalKV({ log, snapshot });
    expect(reopened.get('a')).toBeUndefined();
    expect(reopened.get('b')).toBe('2');
    expect(reopened.size).toBe(1);
  });

  it('a corrupt snapshot throws CorruptSnapshotError instead of losing data silently', () => {
    const log = memFile();
    const snapshot = memFile();
    const db = new WalKV({ log, snapshot });
    db.set('key', 'QQQQQQQQ');
    db.checkpoint();
    snapshot.data = snapshot.data.replace('QQQQQQQQ', 'QQQQRQQQ');
    expect(() => new WalKV({ log, snapshot })).toThrow(CorruptSnapshotError);
  });

  it('compactEvery keeps the log short automatically', () => {
    const log = memFile();
    const snapshot = memFile();
    const db = new WalKV({ log, snapshot, compactEvery: 10 });
    for (let i = 0; i < 25; i++) db.set(`k${i % 7}`, String(i));
    expect(lines(log.data)).toBeLessThan(10);
    const reopened = new WalKV({ log, snapshot });
    for (let k = 0; k < 7; k++) expect(reopened.get(`k${k}`)).toBe(db.get(`k${k}`));
  });

  it('checkpoint without a snapshot file throws', () => {
    const db = new WalKV({ log: memFile() });
    expect(() => db.checkpoint()).toThrow(/snapshot/);
  });
});
