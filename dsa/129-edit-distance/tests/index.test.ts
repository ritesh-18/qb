import { describe, it, expect } from 'vitest';
import { minDistance, withinDistance, editScript, type EditOp } from '../src/index';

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

// Reference: the textbook full-table DP, written as plainly as possible.
function reference(a: string, b: string): number {
  const D: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    D.push([]);
    for (let j = 0; j <= b.length; j++) {
      if (i === 0) D[i]!.push(j);
      else if (j === 0) D[i]!.push(i);
      else {
        const sub = D[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1);
        D[i]!.push(Math.min(sub, D[i - 1]![j]! + 1, D[i]![j - 1]! + 1));
      }
    }
  }
  return D[a.length]![b.length]!;
}

// Apply a few random edits to s (used to make "close" pairs of long strings).
function mutate(rand: () => number, s: string, edits: number, alphabet: string): string {
  let out = s;
  for (let e = 0; e < edits; e++) {
    const pos = Math.floor(rand() * (out.length + 1));
    const ch = alphabet[Math.floor(rand() * alphabet.length)]!;
    const kind = Math.floor(rand() * 3);
    if (kind === 0) out = out.slice(0, pos) + ch + out.slice(pos);
    else if (kind === 1 && pos < out.length) out = out.slice(0, pos) + out.slice(pos + 1);
    else if (pos < out.length) out = out.slice(0, pos) + ch + out.slice(pos + 1);
  }
  return out;
}

function applyScript(a: string, ops: EditOp[]): { result: string; cost: number; consumed: string } {
  let result = '';
  let consumed = '';
  let cost = 0;
  for (const op of ops) {
    if (op.type === 'keep') {
      result += op.char;
      consumed += op.char;
    } else if (op.type === 'replace') {
      result += op.to;
      consumed += op.from;
      cost++;
    } else if (op.type === 'delete') {
      consumed += op.char;
      cost++;
    } else {
      result += op.char;
      cost++;
    }
  }
  expect(consumed).toBe(a);
  return { result, cost, consumed };
}

describe('L1 · edit distance', () => {
  it('solves the classic examples', () => {
    expect(minDistance('horse', 'ros')).toBe(3);
    expect(minDistance('intention', 'execution')).toBe(5);
    expect(minDistance('kitten', 'sitting')).toBe(3);
  });

  it('empty strings cost the other length', () => {
    expect(minDistance('', '')).toBe(0);
    expect(minDistance('', 'abc')).toBe(3);
    expect(minDistance('abcd', '')).toBe(4);
  });

  it('equal strings cost 0, one change costs 1', () => {
    expect(minDistance('same', 'same')).toBe(0);
    expect(minDistance('a', 'b')).toBe(1);
    expect(minDistance('abc', 'abxc')).toBe(1);
    expect(minDistance('Abc', 'abc')).toBe(1); // case-sensitive
  });

  it('is symmetric and matches the reference on random strings', () => {
    const rand = rng(129);
    for (let i = 0; i < 200; i++) {
      const a = randomString(rand, Math.floor(rand() * 12), 'abc');
      const b = randomString(rand, Math.floor(rand() * 12), 'abc');
      expect(minDistance(a, b)).toBe(reference(a, b));
      expect(minDistance(b, a)).toBe(minDistance(a, b));
    }
  });
});

describe('L2 · long strings, and the bounded check', () => {
  it('two 5000-character strings in well under 1.5 s', () => {
    const rand = rng(5);
    const a = randomString(rand, 5000, 'acgt');
    const b = mutate(rand, a, 300, 'acgt');
    const start = performance.now();
    const d = minDistance(a, b);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(d).toBeGreaterThan(0);
    expect(d).toBeLessThanOrEqual(300);
  });

  it('withinDistance agrees with the reference for every k', () => {
    const rand = rng(17);
    for (let i = 0; i < 120; i++) {
      const a = randomString(rand, Math.floor(rand() * 10), 'ab');
      const b = randomString(rand, Math.floor(rand() * 10), 'ab');
      const d = reference(a, b);
      for (let k = 0; k <= 6; k++) expect(withinDistance(a, b, k)).toBe(d <= k);
    }
  });

  it('withinDistance edge cases', () => {
    expect(withinDistance('', '', 0)).toBe(true);
    expect(withinDistance('abc', 'abc', 0)).toBe(true);
    expect(withinDistance('abc', 'abd', 0)).toBe(false);
    expect(withinDistance('a', 'abcdef', 4)).toBe(false); // the length gap alone is 5
    expect(() => withinDistance('a', 'b', -1)).toThrow(RangeError);
  });

  it('withinDistance on 100,000-character strings with k = 20', () => {
    const rand = rng(3);
    const a = randomString(rand, 100_000, 'abcdefgh');
    const near = mutate(rand, a, 8, 'abcdefgh'); // at most 8 edits away
    const far = 'z'.repeat(40) + a.slice(40);
    const start = performance.now();
    expect(withinDistance(a, near, 20)).toBe(true);
    expect(withinDistance(a, far, 20)).toBe(false);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · the edit script', () => {
  it('turns horse into ros with 3 operations', () => {
    const ops = editScript('horse', 'ros');
    const { result, cost } = applyScript('horse', ops);
    expect(result).toBe('ros');
    expect(cost).toBe(3);
  });

  it('empty inputs give pure inserts or deletes', () => {
    expect(editScript('', '')).toEqual([]);
    expect(editScript('', 'ab')).toEqual([
      { type: 'insert', char: 'a' },
      { type: 'insert', char: 'b' },
    ]);
    expect(editScript('ab', '')).toEqual([
      { type: 'delete', char: 'a' },
      { type: 'delete', char: 'b' },
    ]);
  });

  it('identical strings are all keeps', () => {
    expect(editScript('abc', 'abc')).toEqual([
      { type: 'keep', char: 'a' },
      { type: 'keep', char: 'b' },
      { type: 'keep', char: 'c' },
    ]);
  });

  it('random scripts rebuild b at minimum cost', () => {
    const rand = rng(71);
    for (let i = 0; i < 150; i++) {
      const a = randomString(rand, Math.floor(rand() * 12), 'abcd');
      const b = randomString(rand, Math.floor(rand() * 12), 'abcd');
      const { result, cost } = applyScript(a, editScript(a, b));
      expect(result).toBe(b);
      expect(cost).toBe(reference(a, b));
    }
  });

  it('builds a script for 2000-character strings quickly', () => {
    const rand = rng(8);
    const a = randomString(rand, 2000, 'abcd');
    const b = mutate(rand, a, 200, 'abcd');
    const start = performance.now();
    const ops = editScript(a, b);
    expect(performance.now() - start).toBeLessThan(1500);
    const { result, cost } = applyScript(a, ops);
    expect(result).toBe(b);
    expect(cost).toBe(minDistance(a, b));
  });
});
