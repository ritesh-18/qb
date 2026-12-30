import { describe, it, expect } from 'vitest';
import {
  applyPatch,
  diffLines,
  formatUnified,
  lcsLength,
  myersDiff,
  PatchConflictError,
  splitLines,
  unifiedDiff,
  type DiffOp,
} from '../src/index';

/** Seeded PRNG (mulberry32) so "random" tests are the same every run. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomText(rand: () => number, maxLines: number): string {
  const n = Math.floor(rand() * (maxLines + 1));
  const lines: string[] = [];
  for (let i = 0; i < n; i++) lines.push('abc'[Math.floor(rand() * 3)]!);
  return lines.join('\n');
}

const oldSide = (ops: DiffOp[]) => ops.filter((o) => o.type !== 'insert').map((o) => o.line);
const newSide = (ops: DiffOp[]) => ops.filter((o) => o.type !== 'delete').map((o) => o.line);
const edits = (ops: DiffOp[]) => ops.filter((o) => o.type !== 'equal').length;

const TEN = 'a\nb\nc\nd\ne\nf\ng\nh\ni\nj';
const TEN_CHANGED = 'a\nB\nc\nd\ne\nf\ng\nh\nI\nj';

describe('L1 · LCS-based line diff', () => {
  it('lcsLength computes the longest common subsequence length', () => {
    expect(lcsLength(['a', 'b', 'c', 'b', 'd', 'a', 'b'], ['b', 'd', 'c', 'a', 'b', 'a'])).toBe(4);
    expect(lcsLength([], ['a'])).toBe(0);
    expect(lcsLength(['x'], ['x'])).toBe(1);
  });

  it('marks a changed line as delete then insert, in place', () => {
    expect(diffLines('a\nb\nc', 'a\nx\nc')).toEqual([
      { type: 'equal', line: 'a' },
      { type: 'delete', line: 'b' },
      { type: 'insert', line: 'x' },
      { type: 'equal', line: 'c' },
    ]);
  });

  it('identical texts give only equal ops', () => {
    const ops = diffLines('one\ntwo', 'one\ntwo');
    expect(ops.map((o) => o.type)).toEqual(['equal', 'equal']);
  });

  it('treats the empty string as zero lines', () => {
    expect(splitLines('')).toEqual([]);
    expect(splitLines('a\n')).toEqual(['a', '']);
    expect(diffLines('', '')).toEqual([]);
    expect(diffLines('', 'a\nb')).toEqual([
      { type: 'insert', line: 'a' },
      { type: 'insert', line: 'b' },
    ]);
    expect(diffLines('a', '')).toEqual([{ type: 'delete', line: 'a' }]);
  });

  it('on random inputs: rebuilds both sides and keeps exactly the LCS as equal lines', () => {
    const rand = rng(42);
    for (let t = 0; t < 200; t++) {
      const a = randomText(rand, 12);
      const b = randomText(rand, 12);
      const ops = diffLines(a, b);
      expect(oldSide(ops)).toEqual(splitLines(a));
      expect(newSide(ops)).toEqual(splitLines(b));
      expect(ops.length - edits(ops)).toBe(lcsLength(splitLines(a), splitLines(b)));
    }
  });
});

describe('L2 · unified diff with context', () => {
  it('produces separate hunks when changes are far apart', () => {
    expect(unifiedDiff(TEN, TEN_CHANGED, { context: 1 })).toBe(
      [
        '--- a',
        '+++ b',
        '@@ -1,3 +1,3 @@',
        ' a',
        '-b',
        '+B',
        ' c',
        '@@ -8,3 +8,3 @@',
        ' h',
        '-i',
        '+I',
        ' j',
        '',
      ].join('\n'),
    );
  });

  it('merges hunks whose context would touch or overlap (default context 3)', () => {
    const out = unifiedDiff(TEN, TEN_CHANGED, { fromFile: 'old.txt', toFile: 'new.txt' });
    const lines = out.split('\n');
    expect(lines.slice(0, 3)).toEqual(['--- old.txt', '+++ new.txt', '@@ -1,10 +1,10 @@']);
    expect(lines.filter((l) => l.startsWith('@@'))).toHaveLength(1);
    expect(out.endsWith(' j\n')).toBe(true);
  });

  it('returns an empty string when nothing changed', () => {
    expect(unifiedDiff('same\ntext', 'same\ntext')).toBe('');
    expect(unifiedDiff('', '')).toBe('');
  });

  it('uses start 0 for an empty range (insert into or delete everything)', () => {
    expect(unifiedDiff('', 'x\ny')).toBe('--- a\n+++ b\n@@ -0,0 +1,2 @@\n+x\n+y\n');
    expect(unifiedDiff('x', '')).toBe('--- a\n+++ b\n@@ -1,1 +0,0 @@\n-x\n');
  });

  it('context 0 shows only changed lines; formatUnified works on any op list', () => {
    expect(unifiedDiff('a\nb\nc', 'a\nc', { context: 0 })).toBe('--- a\n+++ b\n@@ -2,1 +1,0 @@\n-b\n');
    const ops: DiffOp[] = [
      { type: 'equal', line: 'k' },
      { type: 'insert', line: 'n' },
    ];
    expect(formatUnified(ops, { context: 0 })).toBe('--- a\n+++ b\n@@ -1,0 +2,1 @@\n+n\n');
  });

  it('rejects a negative context', () => {
    expect(() => unifiedDiff('a', 'b', { context: -1 })).toThrow(RangeError);
  });
});

describe('L3 · Myers diff and applying patches', () => {
  it('Myers gives a minimal diff that rebuilds both sides', () => {
    const rand = rng(7);
    for (let t = 0; t < 200; t++) {
      const a = randomText(rand, 15);
      const b = randomText(rand, 15);
      const ops = myersDiff(a, b);
      expect(oldSide(ops)).toEqual(splitLines(a));
      expect(newSide(ops)).toEqual(splitLines(b));
      expect(edits(ops)).toBe(edits(diffLines(a, b)));
    }
  });

  it('Myers is fast on large, similar files (O(ND), not O(N·M))', () => {
    const a: string[] = [];
    for (let i = 0; i < 20_000; i++) a.push(`line ${i}`);
    const b = a.slice();
    for (let i = 1000; i < 20_000; i += 2000) b[i] = `changed ${i}`;
    b.splice(500, 0, 'inserted');
    const start = performance.now();
    const ops = myersDiff(a.join('\n'), b.join('\n'));
    expect(performance.now() - start).toBeLessThan(1500);
    expect(edits(ops)).toBe(21); // 10 deletes + 10 inserts for the changes, + 1 insert
  });

  it('applyPatch(a, unifiedDiff(a, b)) === b for random texts and contexts', () => {
    const rand = rng(99);
    for (let t = 0; t < 150; t++) {
      const a = randomText(rand, 15);
      const b = randomText(rand, 15);
      for (const context of [0, 1, 3]) {
        expect(applyPatch(a, unifiedDiff(a, b, { context }))).toBe(b);
      }
    }
  });

  it('keeps trailing newlines and handles an empty patch', () => {
    const a = 'x\ny\n';
    const b = 'x\nz\ny\n';
    expect(applyPatch(a, unifiedDiff(a, b))).toBe(b);
    expect(applyPatch(a, '')).toBe(a);
  });

  it('throws PatchConflictError when the context does not match', () => {
    const patch = unifiedDiff('a\nb\nc', 'a\nB\nc');
    expect(() => applyPatch('a\nb\nCHANGED', patch)).toThrow(PatchConflictError);
    expect(() => applyPatch('totally\ndifferent', patch)).toThrow(PatchConflictError);
  });

  it('throws PatchConflictError when a hunk points past the end of the file', () => {
    const patch = '--- a\n+++ b\n@@ -9,1 +9,1 @@\n-x\n+y\n';
    expect(() => applyPatch('x', patch)).toThrow(PatchConflictError);
  });
});
