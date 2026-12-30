import { describe, it, expect } from 'vitest';
import { isInterleave, interleaveMask, countInterleavings, MOD } from '../src/index';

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

// Brute force: every choice string that works, in sorted order (small inputs only).
function bruteMasks(s1: string, s2: string, s3: string): string[] {
  if (s1.length + s2.length !== s3.length) return [];
  const out: string[] = [];
  const go = (i: number, j: number, mask: string) => {
    if (i + j === s3.length) {
      out.push(mask);
      return;
    }
    if (i < s1.length && s1[i] === s3[i + j]) go(i + 1, j, mask + '1');
    if (j < s2.length && s2[j] === s3[i + j]) go(i, j + 1, mask + '2');
  };
  go(0, 0, '');
  return out;
}

// Build a random interleaving so that "true" cases are common.
function shuffleTogether(rand: () => number, s1: string, s2: string): string {
  let i = 0;
  let j = 0;
  let out = '';
  while (i < s1.length || j < s2.length) {
    if (j >= s2.length || (i < s1.length && rand() < 0.5)) out += s1[i++];
    else out += s2[j++];
  }
  return out;
}

function applyMask(s1: string, s2: string, mask: string): string {
  let i = 0;
  let j = 0;
  let out = '';
  for (const ch of mask) out += ch === '1' ? s1[i++] : s2[j++];
  return out;
}

describe('L1 · is s3 an interleaving?', () => {
  it('solves the classic examples', () => {
    expect(isInterleave('aabcc', 'dbbca', 'aadbbcbcac')).toBe(true);
    expect(isInterleave('aabcc', 'dbbca', 'aadbbbaccc')).toBe(false);
  });

  it('handles empty strings', () => {
    expect(isInterleave('', '', '')).toBe(true);
    expect(isInterleave('', 'abc', 'abc')).toBe(true);
    expect(isInterleave('abc', '', 'abc')).toBe(true);
    expect(isInterleave('', '', 'a')).toBe(false);
  });

  it('rejects a length mismatch immediately', () => {
    expect(isInterleave('ab', 'cd', 'abcde')).toBe(false);
    expect(isInterleave('ab', 'cd', 'abc')).toBe(false);
  });

  it('keeps the order inside each string', () => {
    expect(isInterleave('ab', 'c', 'bac')).toBe(false);
    expect(isInterleave('ab', 'c', 'acb')).toBe(true);
  });

  it('beats the "prefer s1" greedy', () => {
    expect(isInterleave('ab', 'ac', 'acab')).toBe(true);
    expect(isInterleave('aab', 'aac', 'aacaab')).toBe(true);
  });

  it('matches brute force on random cases (both true and false)', () => {
    const rand = rng(126);
    for (let i = 0; i < 200; i++) {
      const s1 = randomString(rand, Math.floor(rand() * 7), 'ab');
      const s2 = randomString(rand, Math.floor(rand() * 7), 'ab');
      let s3 = shuffleTogether(rand, s1, s2);
      if (rand() < 0.4 && s3.length > 0) {
        const k = Math.floor(rand() * s3.length);
        s3 = s3.slice(0, k) + (s3[k] === 'a' ? 'b' : 'a') + s3.slice(k + 1);
      }
      expect(isInterleave(s1, s2, s3)).toBe(bruteMasks(s1, s2, s3).length > 0);
    }
  });
});

describe('L2 · long inputs', () => {
  it('a 2000 + 2000 case that defeats plain recursion returns false fast', () => {
    const s1 = 'a'.repeat(2000);
    const s2 = 'a'.repeat(1999) + 'c';
    const s3 = 'a'.repeat(3999) + 'b';
    const start = performance.now();
    expect(isInterleave(s1, s2, s3)).toBe(false);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('a 2000 + 2000 true case returns true fast', () => {
    const rand = rng(4);
    const s1 = randomString(rand, 2000, 'ab');
    const s2 = randomString(rand, 2000, 'ab');
    const s3 = shuffleTogether(rand, s1, s2);
    const start = performance.now();
    expect(isInterleave(s1, s2, s3)).toBe(true);
    expect(isInterleave(s2, s1, s3)).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('one very long string and one short one', () => {
    const long = 'xy'.repeat(100_000);
    expect(isInterleave(long, 'z', 'z' + long)).toBe(true);
    expect(isInterleave(long, 'z', long.slice(0, 1000) + 'z' + long.slice(1000))).toBe(true);
    expect(isInterleave(long, 'z', long + 'q')).toBe(false);
  });

  it('a single wrong character at the very end is detected', () => {
    const rand = rng(10);
    const s1 = randomString(rand, 1500, 'ab');
    const s2 = randomString(rand, 1500, 'ab');
    const s3 = shuffleTogether(rand, s1, s2);
    const broken = s3.slice(0, -1) + 'c';
    expect(isInterleave(s1, s2, broken)).toBe(false);
  });
});

describe('L3 · which characters came from where, and how many ways', () => {
  it('returns the smallest mask, preferring s1', () => {
    expect(interleaveMask('ab', 'c', 'acb')).toBe('121');
    expect(interleaveMask('a', 'a', 'aa')).toBe('12');
    expect(interleaveMask('', '', '')).toBe('');
  });

  it('returns null when no interleaving exists', () => {
    expect(interleaveMask('aabcc', 'dbbca', 'aadbbbaccc')).toBeNull();
    expect(interleaveMask('a', 'b', 'abc')).toBeNull();
  });

  it('mask matches the brute-force minimum and rebuilds s3', () => {
    const rand = rng(61);
    for (let i = 0; i < 150; i++) {
      const s1 = randomString(rand, Math.floor(rand() * 7), 'ab');
      const s2 = randomString(rand, Math.floor(rand() * 7), 'ab');
      const s3 = rand() < 0.8 ? shuffleTogether(rand, s1, s2) : randomString(rand, s1.length + s2.length, 'ab');
      const all = bruteMasks(s1, s2, s3);
      const mask = interleaveMask(s1, s2, s3);
      if (all.length === 0) expect(mask).toBeNull();
      else {
        expect(mask).toBe(all[0]);
        expect(applyMask(s1, s2, mask!)).toBe(s3);
      }
    }
  });

  it('counts choice strings, matching brute force', () => {
    expect(countInterleavings('a', 'a', 'aa')).toBe(2);
    expect(countInterleavings('ab', 'cd', 'abcd')).toBe(1);
    expect(countInterleavings('ab', 'cd', 'abc')).toBe(0);
    const rand = rng(17);
    for (let i = 0; i < 150; i++) {
      const s1 = randomString(rand, Math.floor(rand() * 7), 'ab');
      const s2 = randomString(rand, Math.floor(rand() * 7), 'ab');
      const s3 = shuffleTogether(rand, s1, s2);
      expect(countInterleavings(s1, s2, s3)).toBe(bruteMasks(s1, s2, s3).length);
    }
  });

  it('all-same strings: C(m+n, m) ways, modulo p', () => {
    expect(countInterleavings('aaa', 'aa', 'aaaaa')).toBe(10);
    // C(2000, 1000) mod p via Pascal's rule
    let row = [1];
    for (let n = 1; n <= 2000; n++) {
      const next = new Array<number>(n + 1).fill(1);
      for (let k = 1; k < n; k++) next[k] = (row[k - 1]! + row[k]!) % MOD;
      row = next;
    }
    expect(countInterleavings('a'.repeat(1000), 'a'.repeat(1000), 'a'.repeat(2000))).toBe(row[1000]);
  });

  it('builds a mask for 1500 + 1500 characters quickly', () => {
    const rand = rng(23);
    const s1 = randomString(rand, 1500, 'abc');
    const s2 = randomString(rand, 1500, 'abc');
    const s3 = shuffleTogether(rand, s1, s2);
    const start = performance.now();
    const mask = interleaveMask(s1, s2, s3);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(applyMask(s1, s2, mask!)).toBe(s3);
  });
});
