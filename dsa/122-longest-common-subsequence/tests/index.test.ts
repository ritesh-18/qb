import { describe, it, expect } from 'vitest';
import { lcsLength, lcsString, diffLines, type DiffOp } from '../src/index';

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

function randomString(rand: () => number, len: number, alphabet: string): string {
  let s = '';
  for (let i = 0; i < len; i++) s += alphabet[Math.floor(rand() * alphabet.length)];
  return s;
}

function isSubsequence(sub: string, s: string): boolean {
  let i = 0;
  for (let j = 0; j < s.length && i < sub.length; j++) if (s[j] === sub[i]) i++;
  return i === sub.length;
}

// Brute force: try every subsequence of the shorter string (only for length <= 12).
function bruteLcs(a: string, b: string): number {
  if (a.length > b.length) [a, b] = [b, a];
  let best = 0;
  for (let mask = 0; mask < 1 << a.length; mask++) {
    let sub = '';
    for (let i = 0; i < a.length; i++) if (mask & (1 << i)) sub += a[i];
    if (sub.length > best && isSubsequence(sub, b)) best = sub.length;
  }
  return best;
}

function applyDiff(ops: DiffOp[]): { before: string[]; after: string[]; kept: number } {
  const before: string[] = [];
  const after: string[] = [];
  let kept = 0;
  for (const op of ops) {
    if (op.type !== 'insert') before.push(op.line);
    if (op.type !== 'delete') after.push(op.line);
    if (op.type === 'keep') kept++;
  }
  return { before, after, kept };
}

describe('L1 · length of the LCS', () => {
  it('handles the classic examples', () => {
    expect(lcsLength('abcde', 'ace')).toBe(3);
    expect(lcsLength('abc', 'abc')).toBe(3);
    expect(lcsLength('abc', 'def')).toBe(0);
    expect(lcsLength('AGGTAB', 'GXTXAYB')).toBe(4);
  });

  it('empty strings give 0', () => {
    expect(lcsLength('', '')).toBe(0);
    expect(lcsLength('', 'abc')).toBe(0);
    expect(lcsLength('xyz', '')).toBe(0);
  });

  it('single characters and repeated letters', () => {
    expect(lcsLength('a', 'a')).toBe(1);
    expect(lcsLength('a', 'b')).toBe(0);
    expect(lcsLength('aaaa', 'aa')).toBe(2);
    expect(lcsLength('abab', 'baba')).toBe(3);
  });

  it('is symmetric', () => {
    expect(lcsLength('ace', 'abcde')).toBe(lcsLength('abcde', 'ace'));
    expect(lcsLength('xay', 'aaaa')).toBe(1);
  });
});

describe('L2 · fast and memory-light', () => {
  it('matches brute force on random small strings', () => {
    const rand = rng(122);
    for (let i = 0; i < 200; i++) {
      const a = randomString(rand, Math.floor(rand() * 11), 'abc');
      const b = randomString(rand, Math.floor(rand() * 11), 'abcd');
      expect(lcsLength(a, b)).toBe(bruteLcs(a, b));
    }
  });

  it('two 5000-character strings in well under 1.5 s', () => {
    const rand = rng(5);
    const a = randomString(rand, 5000, 'acgt');
    const b = randomString(rand, 5000, 'acgt');
    const start = performance.now();
    const len = lcsLength(a, b);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(len).toBeGreaterThan(2500); // random DNA strings share a long LCS
    expect(len).toBeLessThanOrEqual(5000);
  });

  it('a very long string against a short one', () => {
    const long = 'x'.repeat(200_000) + 'hello' + 'y'.repeat(200_000);
    expect(lcsLength(long, 'help')).toBe(3);
    expect(lcsLength('yolo', long)).toBe(2);
  });

  it('identical long strings give their full length', () => {
    const s = randomString(rng(9), 3000, 'ab');
    expect(lcsLength(s, s)).toBe(3000);
    expect(lcsLength(s, s.slice(1))).toBe(2999);
  });
});

describe('L3 · reconstruct the subsequence and a diff', () => {
  it('returns an actual LCS', () => {
    expect(lcsString('abcde', 'ace')).toBe('ace');
    expect(lcsString('abc', 'def')).toBe('');
    expect(lcsString('', 'abc')).toBe('');
  });

  it('random cases: result is common and has the right length', () => {
    const rand = rng(31);
    for (let i = 0; i < 150; i++) {
      const a = randomString(rand, Math.floor(rand() * 12), 'abc');
      const b = randomString(rand, Math.floor(rand() * 12), 'abc');
      const s = lcsString(a, b);
      expect(isSubsequence(s, a)).toBe(true);
      expect(isSubsequence(s, b)).toBe(true);
      expect(s.length).toBe(bruteLcs(a, b));
    }
  });

  it('diffLines produces a minimal edit script', () => {
    const a = ['import x', 'const a = 1', 'const b = 2', 'export a'];
    const b = ['import x', 'const a = 1', 'const c = 3', 'export a', 'export c'];
    const ops = diffLines(a, b);
    const { before, after, kept } = applyDiff(ops);
    expect(before).toEqual(a);
    expect(after).toEqual(b);
    expect(kept).toBe(3);
    expect(ops.filter((o) => o.type === 'delete')).toEqual([{ type: 'delete', line: 'const b = 2' }]);
  });

  it('diffLines handles empty sides', () => {
    expect(diffLines([], [])).toEqual([]);
    expect(diffLines(['a'], [])).toEqual([{ type: 'delete', line: 'a' }]);
    expect(diffLines([], ['a', 'b'])).toEqual([
      { type: 'insert', line: 'a' },
      { type: 'insert', line: 'b' },
    ]);
  });

  it('random diffs rebuild both files and keep exactly LCS lines', () => {
    const rand = rng(77);
    const vocab = ['{', '}', 'return x', 'let y', 'if (z)', ''];
    for (let i = 0; i < 100; i++) {
      const a = Array.from({ length: Math.floor(rand() * 12) }, () => vocab[Math.floor(rand() * vocab.length)]!);
      const b = Array.from({ length: Math.floor(rand() * 12) }, () => vocab[Math.floor(rand() * vocab.length)]!);
      const { before, after, kept } = applyDiff(diffLines(a, b));
      expect(before).toEqual(a);
      expect(after).toEqual(b);
      // Map each distinct line to one character so the string LCS can check the count.
      const code = (xs: string[]) => xs.map((x) => String.fromCharCode(97 + vocab.indexOf(x))).join('');
      expect(kept).toBe(lcsLength(code(a), code(b)));
    }
  });

  it('reconstructs 2000-character inputs quickly', () => {
    const rand = rng(3);
    const a = randomString(rand, 2000, 'abcd');
    const b = randomString(rand, 2000, 'abcd');
    const start = performance.now();
    const s = lcsString(a, b);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(isSubsequence(s, a) && isSubsequence(s, b)).toBe(true);
    expect(s.length).toBe(lcsLength(a, b));
  });
});
