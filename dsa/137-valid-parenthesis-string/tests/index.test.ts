import { describe, it, expect } from 'vitest';
import { checkValidString, resolveStars } from '../src/index';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomBrackets(rand: () => number, n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) s += '()*'[Math.floor(rand() * 3)]!;
  return s;
}

// Brute force: try all three choices for every '*'. O(3^stars × n).
function bruteValid(s: string): boolean {
  const go = (i: number, open: number): boolean => {
    if (open < 0) return false;
    if (i === s.length) return open === 0;
    const c = s[i];
    if (c === '(') return go(i + 1, open + 1);
    if (c === ')') return go(i + 1, open - 1);
    return go(i + 1, open + 1) || go(i + 1, open - 1) || go(i + 1, open);
  };
  return go(0, 0);
}

// Checks that `out` is a legal resolution of `s` and is balanced.
function expectResolution(s: string, out: string): void {
  expect(out.length).toBe(s.length);
  let open = 0;
  for (let i = 0; i < s.length; i++) {
    const c = out[i]!;
    if (s[i] === '*') expect('()_').toContain(c);
    else expect(c).toBe(s[i]);
    if (c === '(') open++;
    if (c === ')') open--;
    expect(open).toBeGreaterThanOrEqual(0);
  }
  expect(open).toBe(0);
}

describe('L1 · is it valid?', () => {
  it('accepts the classic valid examples', () => {
    expect(checkValidString('()')).toBe(true);
    expect(checkValidString('(*)')).toBe(true);
    expect(checkValidString('(*))')).toBe(true);
  });

  it('rejects strings that cannot be balanced', () => {
    expect(checkValidString(')*(')).toBe(false);
    expect(checkValidString('(((*)')).toBe(false);
    expect(checkValidString('*(')).toBe(false);
  });

  it('handles empty, stars only and single characters', () => {
    expect(checkValidString('')).toBe(true);
    expect(checkValidString('***')).toBe(true);
    expect(checkValidString('(')).toBe(false);
    expect(checkValidString(')')).toBe(false);
  });

  it('throws a RangeError for other characters', () => {
    expect(() => checkValidString('(a)')).toThrow(RangeError);
    expect(() => checkValidString('[]')).toThrow(RangeError);
  });

  it('matches brute force on 500 random strings', () => {
    const rand = mulberry32(137);
    for (let t = 0; t < 500; t++) {
      const s = randomBrackets(rand, Math.floor(rand() * 13));
      expect(checkValidString(s)).toBe(bruteValid(s));
    }
  });
});

describe('L2 · O(n) time, O(1) space', () => {
  it('does not let the lower bound go negative', () => {
    // A naive "count stars as flexible" check without clamping gets these wrong.
    expect(checkValidString('(*)(')).toBe(false);
    expect(checkValidString('**((')).toBe(false);
    expect(checkValidString('(*()')).toBe(true);
  });

  it('handles a deep 300,000-character valid string quickly', () => {
    const n = 100_000;
    const s = '('.repeat(n) + '*'.repeat(n) + ')'.repeat(n);
    const start = performance.now();
    expect(checkValidString(s)).toBe(true);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('rejects a 300,000-character string that is one short quickly', () => {
    const n = 100_000;
    // One '(' is left over, and every '*' comes before it, so none can close it.
    const s = '*'.repeat(n) + '('.repeat(n) + ')'.repeat(n - 1);
    const start = performance.now();
    expect(checkValidString(s)).toBe(false);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('handles 300,000 random characters with many stars quickly', () => {
    const rand = mulberry32(2137);
    const parts: string[] = [];
    for (let i = 0; i < 300_000; i++) parts.push(rand() < 0.5 ? '*' : rand() < 0.5 ? '(' : ')');
    const s = parts.join('');
    const start = performance.now();
    const result = checkValidString(s);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(result).toBe(resolveStarsReference(s) !== null);
  });
});

// A second, independent O(n) check used only by the big random test above:
// left-to-right with stars as '(' must never go negative, and right-to-left with stars as ')' too.
function resolveStarsReference(s: string): string | null {
  let bal = 0;
  for (const c of s) { bal += c === ')' ? -1 : 1; if (bal < 0) return null; }
  bal = 0;
  for (let i = s.length - 1; i >= 0; i--) { bal += s[i] === '(' ? -1 : 1; if (bal < 0) return null; }
  return s;
}

describe('L3 · show the choice', () => {
  it('turns stars into brackets where needed', () => {
    expect(resolveStars('(*))')).toBe('(())');
    expect(resolveStars('(()*')).toBe('(())');
  });

  it('turns unused stars into underscores', () => {
    expect(resolveStars('(*)')).toBe('(_)');
    expect(resolveStars('*')).toBe('_');
    expect(resolveStars('')).toBe('');
  });

  it('returns null when it cannot be balanced', () => {
    expect(resolveStars('))')).toBeNull();
    expect(resolveStars('*(')).toBeNull();
    expect(resolveStars(')*(')).toBeNull();
  });

  it('throws a RangeError for other characters', () => {
    expect(() => resolveStars('(x)')).toThrow(RangeError);
  });

  it('returns a valid resolution exactly when one exists, on 500 random strings', () => {
    const rand = mulberry32(3137);
    for (let t = 0; t < 500; t++) {
      const s = randomBrackets(rand, Math.floor(rand() * 13));
      const out = resolveStars(s);
      if (bruteValid(s)) {
        expect(out).not.toBeNull();
        expectResolution(s, out!);
      } else {
        expect(out).toBeNull();
      }
    }
  });

  it('resolves a 300,000-character string quickly', () => {
    const n = 100_000;
    const s = '*'.repeat(n) + '('.repeat(n) + '*'.repeat(n);
    const start = performance.now();
    const out = resolveStars(s);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out).not.toBeNull();
    expect(out!.slice(0, n)).toBe('_'.repeat(n));
    expect(out!.slice(2 * n)).toBe(')'.repeat(n));
  });
});
