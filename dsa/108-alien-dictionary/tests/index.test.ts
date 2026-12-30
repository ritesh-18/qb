import { describe, it, expect } from 'vitest';
import { alienOrder, alienOrderDetails } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function letters(words: string[]): string[] {
  return [...new Set(words.join(''))].sort();
}

/** Is `order` a valid answer: every letter exactly once, and the words sorted under it? */
function isValidOrder(words: string[], order: string): boolean {
  const ls = letters(words);
  if (order.length !== ls.length || [...order].sort().join('') !== ls.join('')) return false;
  const rank = new Map([...order].map((c, i) => [c, i]));
  for (let i = 0; i + 1 < words.length; i++) {
    const a = words[i]!, b = words[i + 1]!;
    let j = 0;
    while (j < a.length && j < b.length && a[j] === b[j]) j++;
    if (j === a.length || j === b.length) { if (a.length > b.length) return false; continue; }
    if (rank.get(a[j]!)! > rank.get(b[j]!)!) return false;
  }
  return true;
}

// Brute force: try every permutation of the letters.
function allValidOrders(words: string[]): string[] {
  const ls = letters(words);
  const out: string[] = [];
  const used = new Array<boolean>(ls.length).fill(false);
  const go = (cur: string) => {
    if (cur.length === ls.length) { if (isValidOrder(words, cur)) out.push(cur); return; }
    ls.forEach((c, i) => { if (!used[i]) { used[i] = true; go(cur + c); used[i] = false; } });
  };
  go('');
  return out; // generated in alphabetical order
}

// Random words sorted under a random hidden alphabet; sometimes swap two words to break it.
function randomCase(rand: () => number, alphabet: string, count: number, maxLen: number, breakIt: boolean): string[] {
  const hidden = [...alphabet].sort(() => rand() - 0.5);
  const rank = new Map(hidden.map((c, i) => [c, i]));
  const words: string[] = [];
  for (let i = 0; i < count; i++) {
    let w = '';
    const len = 1 + Math.floor(rand() * maxLen);
    for (let j = 0; j < len; j++) w += alphabet[Math.floor(rand() * alphabet.length)];
    words.push(w);
  }
  words.sort((a, b) => {
    for (let j = 0; j < Math.min(a.length, b.length); j++) if (a[j] !== b[j]) return rank.get(a[j]!)! - rank.get(b[j]!)!;
    return a.length - b.length;
  });
  if (breakIt && words.length > 1) {
    const i = Math.floor(rand() * words.length), j = Math.floor(rand() * words.length);
    [words[i], words[j]] = [words[j]!, words[i]!];
  }
  return words;
}

describe('L1 · find a valid alien alphabet order', () => {
  it('solves the classic example (only one order is valid)', () => {
    expect(alienOrder(['wrt', 'wrf', 'er', 'ett', 'rftt'])).toBe('wertf');
  });

  it('returns a valid order when several exist', () => {
    // Rules: b < d (from "ab" vs "ad") and a < c (from "ad" vs "c"). Many orders satisfy both.
    const words = ['ab', 'ad', 'c'];
    const got = alienOrder(words);
    expect(isValidOrder(words, got)).toBe(true);
    expect(got.indexOf('b')).toBeLessThan(got.indexOf('d'));
  });

  it('returns "" for a cycle and for a word followed by its own prefix', () => {
    expect(alienOrder(['z', 'x', 'z'])).toBe('');
    expect(alienOrder(['abc', 'ab'])).toBe('');
  });

  it('handles an empty list, one word, equal words and a prefix before its extension', () => {
    expect(alienOrder([])).toBe('');
    expect([...alienOrder(['cab'])].sort().join('')).toBe('abc');
    expect(alienOrder(['q', 'q', 'q'])).toBe('q');
    expect(isValidOrder(['ab', 'abc'], alienOrder(['ab', 'abc']))).toBe(true);
  });

  it('throws RangeError for characters outside a-z', () => {
    expect(() => alienOrder(['ab', 'aB'])).toThrow(RangeError);
    expect(() => alienOrder(['a1'])).toThrow(RangeError);
  });

  it('agrees with brute force on 300 random cases (valid or broken)', () => {
    const rand = mulberry32(108);
    for (let t = 0; t < 300; t++) {
      const words = randomCase(rand, 'abcdef'.slice(0, 2 + Math.floor(rand() * 5)), 1 + Math.floor(rand() * 8), 4, rand() < 0.4);
      const got = alienOrder(words);
      const anyValid = allValidOrders(words).length > 0;
      if (anyValid) expect(isValidOrder(words, got)).toBe(true);
      else expect(got).toBe('');
    }
  });
});

describe('L2 · linear in the total input size', () => {
  it('100,000 words sorted under a hidden alphabet finish quickly (comparing all pairs would not)', () => {
    const rand = mulberry32(26);
    const words = randomCase(rand, 'abcdefghijklmnopqrstuvwxyz', 100_000, 8, false);
    const start = performance.now();
    const got = alienOrder(words);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(isValidOrder(words, got)).toBe(true);
  });

  it('recovers the full hidden alphabet when it is forced', () => {
    const hidden = 'qwertyuiopasdfghjklzxcvbnm';
    const words = [...hidden]; // one-letter words in hidden order force every rule
    expect(alienOrder(words)).toBe(hidden);
  });

  it('detects a cycle hidden among 100,000 valid words', () => {
    const rand = mulberry32(27);
    const words = randomCase(rand, 'abcdefghij', 100_000, 6, false);
    words.push('a', 'b', 'a'); // forces a < b and b < a
    expect(alienOrder(words)).toBe('');
  });

  it('handles very long words', () => {
    const long = 'a'.repeat(100_000);
    expect(alienOrder([long + 'b', long + 'c', 'c'])).toBe('abc');
  });
});

describe('L3 · smallest valid order, and is it unique?', () => {
  it('a forced order is unique', () => {
    expect(alienOrderDetails(['wrt', 'wrf', 'er', 'ett', 'rftt'])).toEqual({ order: 'wertf', unique: true });
  });

  it('picks the alphabetically smallest when several orders are valid', () => {
    // c < b is the only rule; a and d are free.
    expect(alienOrderDetails(['ca', 'cd', 'b'])).toEqual({ order: 'acbd', unique: false });
  });

  it('reports invalid input as { order: "", unique: false }', () => {
    expect(alienOrderDetails(['z', 'x', 'z'])).toEqual({ order: '', unique: false });
    expect(alienOrderDetails(['abc', 'ab'])).toEqual({ order: '', unique: false });
  });

  it('handles an empty list and a single letter', () => {
    expect(alienOrderDetails([])).toEqual({ order: '', unique: true });
    expect(alienOrderDetails(['aaa'])).toEqual({ order: 'a', unique: true });
    expect(alienOrderDetails(['ab'])).toEqual({ order: 'ab', unique: false });
  });

  it('agrees with brute force on 300 random cases', () => {
    const rand = mulberry32(1080);
    for (let t = 0; t < 300; t++) {
      const words = randomCase(rand, 'abcdef'.slice(0, 1 + Math.floor(rand() * 6)), 1 + Math.floor(rand() * 10), 4, rand() < 0.3);
      const all = allValidOrders(words);
      const expected = all.length === 0 ? { order: '', unique: false } : { order: all[0]!, unique: all.length === 1 };
      expect(alienOrderDetails(words)).toEqual(expected);
    }
  });
});
