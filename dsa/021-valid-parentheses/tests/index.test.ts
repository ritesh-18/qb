import { describe, it, expect } from 'vitest';
import { isValid, firstError, minRemoveToMakeValid } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute force: keep deleting adjacent matching pairs until nothing changes. O(n²).
function bruteIsValid(s: string): boolean {
  let prev = '';
  while (prev !== s) {
    prev = s;
    s = s.replace('()', '').replace('[]', '').replace('{}', '');
  }
  return s === '';
}

function isBalancedRound(s: string): boolean {
  let depth = 0;
  for (const ch of s) {
    if (ch === '(') depth++;
    else if (ch === ')' && --depth < 0) return false;
  }
  return depth === 0;
}

function isSubsequence(small: string, big: string): boolean {
  let j = 0;
  for (let i = 0; i < big.length && j < small.length; i++) if (big[i] === small[j]) j++;
  return j === small.length;
}

describe('L1 · isValid', () => {
  it('accepts balanced strings', () => {
    expect(isValid('()')).toBe(true);
    expect(isValid('()[]{}')).toBe(true);
    expect(isValid('{[()()]}')).toBe(true);
  });

  it('rejects wrong order and wrong type', () => {
    expect(isValid('(]')).toBe(false);
    expect(isValid('([)]')).toBe(false);
    expect(isValid(')(')).toBe(false);
  });

  it('handles empty input and unclosed or unopened brackets', () => {
    expect(isValid('')).toBe(true);
    expect(isValid('(')).toBe(false);
    expect(isValid(']')).toBe(false);
    expect(isValid('((')).toBe(false);
    expect(isValid('(((())')).toBe(false);
  });

  it('matches a brute-force reference on 500 random strings', () => {
    const rnd = mulberry32(21);
    const chars = '()[]{}';
    for (let t = 0; t < 500; t++) {
      const n = Math.floor(rnd() * 12);
      let s = '';
      for (let i = 0; i < n; i++) s += chars[Math.floor(rnd() * 6)];
      expect(isValid(s)).toBe(bruteIsValid(s));
    }
  });
});

describe('L2 · firstError, one pass', () => {
  it('returns -1 for balanced input and ignores other characters', () => {
    expect(firstError('')).toBe(-1);
    expect(firstError('if (a[i] > 0) { f(x); }')).toBe(-1);
    expect(firstError('no brackets here')).toBe(-1);
  });

  it('points at the first bad closing bracket', () => {
    expect(firstError('(]')).toBe(1);
    expect(firstError('a)b')).toBe(1);
    expect(firstError('{[(])}')).toBe(3);
  });

  it('points at the earliest unclosed opener when input ends early', () => {
    expect(firstError('(')).toBe(0);
    expect(firstError('x(()')).toBe(1);
    expect(firstError('()[{}(')).toBe(2);
  });

  it('isValid handles 1,000,000 nested brackets quickly', () => {
    const half = 500_000;
    const good = '('.repeat(half) + ')'.repeat(half);
    const start = performance.now();
    expect(isValid(good)).toBe(true);
    expect(isValid(good + '(')).toBe(false);
    expect(firstError(good.slice(0, -1))).toBe(0);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('L3 · minRemoveToMakeValid', () => {
  it('removes a stray closing bracket', () => {
    const out = minRemoveToMakeValid('a)b(c)d');
    expect(out).toBe('ab(c)d');
  });

  it('removes unclosed openers', () => {
    expect(minRemoveToMakeValid('))((')).toBe('');
    expect(minRemoveToMakeValid('(a(b)')).toHaveLength(4);
  });

  it('leaves valid strings and empty input unchanged', () => {
    expect(minRemoveToMakeValid('')).toBe('');
    expect(minRemoveToMakeValid('lee(t(c)o)de')).toBe('lee(t(c)o)de');
    expect(minRemoveToMakeValid('abc')).toBe('abc');
  });

  it('on random input, returns a balanced subsequence with the fewest removals', () => {
    const rnd = mulberry32(2101);
    const chars = '()ab';
    for (let t = 0; t < 300; t++) {
      const n = Math.floor(rnd() * 20);
      let s = '';
      for (let i = 0; i < n; i++) s += chars[Math.floor(rnd() * 4)];
      // Minimum removals = unmatched ')' while scanning + '(' left open at the end.
      let open = 0;
      let bad = 0;
      for (const ch of s) {
        if (ch === '(') open++;
        else if (ch === ')') {
          if (open > 0) open--;
          else bad++;
        }
      }
      const out = minRemoveToMakeValid(s);
      expect(isBalancedRound(out)).toBe(true);
      expect(isSubsequence(out, s)).toBe(true);
      expect(out.length).toBe(s.length - bad - open);
    }
  });
});
