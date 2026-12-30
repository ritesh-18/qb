import { describe, it, expect } from 'vitest';
import { groupAnagrams, anagramKey, AnagramIndex } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randInt = (rng: () => number, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
const randWord = (rng: () => number, len: number, letters = 26) =>
  Array.from({ length: len }, () => String.fromCharCode(97 + randInt(rng, 0, letters - 1))).join('');

// Brute-force reference: compare each word with the first word of every existing group.
const sorted = (w: string) => [...w].sort().join('');
function bruteGroup(words: string[]): string[][] {
  const groups: string[][] = [];
  for (const w of words) {
    const g = groups.find((grp) => sorted(grp[0]!) === sorted(w));
    if (g) g.push(w);
    else groups.push([w]);
  }
  return groups;
}

describe('L1 · group the words', () => {
  it('groups the classic example in first-appearance order', () => {
    expect(groupAnagrams(['eat', 'tea', 'tan', 'ate', 'nat', 'bat'])).toEqual([
      ['eat', 'tea', 'ate'],
      ['tan', 'nat'],
      ['bat'],
    ]);
  });

  it('handles empty input, a single word and the empty string', () => {
    expect(groupAnagrams([])).toEqual([]);
    expect(groupAnagrams(['a'])).toEqual([['a']]);
    expect(groupAnagrams(['', 'b', ''])).toEqual([['', ''], ['b']]);
  });

  it('keeps duplicates and separates same letters with different counts', () => {
    expect(groupAnagrams(['ab', 'ba', 'ab'])).toEqual([['ab', 'ba', 'ab']]);
    expect(groupAnagrams(['aab', 'abb', 'bab'])).toEqual([['aab'], ['abb', 'bab']]);
  });

  it('does not confuse words whose letter counts could collide without separators', () => {
    // counts "1,11" vs "11,1" style collisions: a once + b eleven times vs a eleven times + b once
    const w1 = 'a' + 'b'.repeat(11);
    const w2 = 'a'.repeat(11) + 'b';
    expect(groupAnagrams([w1, w2])).toEqual([[w1], [w2]]);
  });

  it('agrees with brute force on random word lists', () => {
    const rng = mulberry32(41);
    for (let t = 0; t < 200; t++) {
      const words = Array.from({ length: randInt(rng, 0, 15) }, () => randWord(rng, randInt(rng, 0, 4), 3));
      expect(groupAnagrams(words)).toEqual(bruteGroup(words));
    }
  });
});

describe('L2 · linear-time key and scale', () => {
  it('anagramKey has the exact format', () => {
    expect(anagramKey('aab')).toBe('2,1' + ',0'.repeat(24));
    expect(anagramKey('')).toBe(new Array(26).fill(0).join(','));
    expect(anagramKey('z')).toBe('0,'.repeat(25) + '1');
  });

  it('anagramKey is equal exactly for anagrams', () => {
    expect(anagramKey('listen')).toBe(anagramKey('silent'));
    expect(anagramKey('aab')).not.toBe(anagramKey('abb'));
    const rng = mulberry32(42);
    for (let t = 0; t < 200; t++) {
      const a = randWord(rng, randInt(rng, 0, 6), 3);
      const b = randWord(rng, randInt(rng, 0, 6), 3);
      expect(anagramKey(a) === anagramKey(b)).toBe(sorted(a) === sorted(b));
    }
  });

  it('handles long words with counts above 9', () => {
    const w = 'c'.repeat(123) + 'a'.repeat(10);
    expect(anagramKey(w).split(',').slice(0, 3)).toEqual(['10', '0', '123']);
  });

  it('groups 100k words quickly (pairwise comparison would time out)', () => {
    const rng = mulberry32(43);
    const words = Array.from({ length: 100_000 }, () => randWord(rng, 8));
    const start = performance.now();
    const groups = groupAnagrams(words);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(groups.reduce((n, g) => n + g.length, 0)).toBe(100_000);
  });
});

describe('L3 · live anagram index', () => {
  it('answers anagram queries for words that were never added', () => {
    const idx = new AnagramIndex();
    idx.add('listen');
    idx.add('silent');
    idx.add('stone');
    expect(idx.anagramsOf('enlist')).toEqual(['listen', 'silent']);
    expect(idx.anagramsOf('notes')).toEqual(['stone']);
    expect(idx.anagramsOf('xyz')).toEqual([]);
    expect(idx.groupCount).toBe(2);
  });

  it('removes one copy at a time and reports missing words', () => {
    const idx = new AnagramIndex();
    idx.add('ab');
    idx.add('ba');
    idx.add('ab');
    expect(idx.remove('ab')).toBe(true);
    expect(idx.anagramsOf('ab')).toEqual(['ba', 'ab']);
    expect(idx.remove('aab')).toBe(false);
    expect(idx.remove('zz')).toBe(false);
  });

  it('drops a group when its last word is removed', () => {
    const idx = new AnagramIndex();
    idx.add('cat');
    idx.add('dog');
    expect(idx.groupCount).toBe(2);
    expect(idx.remove('cat')).toBe(true);
    expect(idx.groupCount).toBe(1);
    expect(idx.anagramsOf('act')).toEqual([]);
    expect(idx.remove('cat')).toBe(false);
  });

  it('returns a copy, so callers cannot corrupt the index', () => {
    const idx = new AnagramIndex();
    idx.add('ab');
    const res = idx.anagramsOf('ba');
    res.push('hacked');
    expect(idx.anagramsOf('ba')).toEqual(['ab']);
  });
});
