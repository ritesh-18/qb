import { describe, it, expect } from 'vitest';
import { Trie } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomWord(rand: () => number, alphabet: string, maxLen: number): string {
  const len = 1 + Math.floor(rand() * maxLen);
  let s = '';
  for (let i = 0; i < len; i++) s += alphabet[Math.floor(rand() * alphabet.length)];
  return s;
}

// Brute-force reference: a plain list of words (a multiset).
class ListTrie {
  words: string[] = [];
  insert(w: string) { this.words.push(w); }
  countEq(w: string) { return this.words.filter((x) => x === w).length; }
  countPrefix(p: string) { return this.words.filter((x) => x.startsWith(p)).length; }
  erase(w: string) {
    const i = this.words.indexOf(w);
    if (i < 0) return false;
    this.words.splice(i, 1);
    return true;
  }
}

describe('L1 · insert, search, startsWith', () => {
  it('finds inserted words and rejects missing ones', () => {
    const t = new Trie();
    t.insert('apple');
    expect(t.search('apple')).toBe(true);
    expect(t.search('app')).toBe(false);
    expect(t.search('apples')).toBe(false);
    expect(t.search('banana')).toBe(false);
  });

  it('startsWith is true for any prefix of a stored word, including the whole word', () => {
    const t = new Trie();
    t.insert('apple');
    expect(t.startsWith('app')).toBe(true);
    expect(t.startsWith('apple')).toBe(true);
    expect(t.startsWith('apx')).toBe(false);
    t.insert('app');
    expect(t.search('app')).toBe(true);
  });

  it('handles the empty string and an empty trie', () => {
    const t = new Trie();
    expect(t.startsWith('')).toBe(false);
    expect(t.search('')).toBe(false);
    t.insert('a');
    expect(t.startsWith('')).toBe(true);
    expect(t.search('')).toBe(false);
    t.insert('');
    expect(t.search('')).toBe(true);
  });

  it('is case-sensitive and works with non-letter characters', () => {
    const t = new Trie();
    t.insert('Hello-World 42');
    expect(t.search('hello-world 42')).toBe(false);
    expect(t.search('Hello-World 42')).toBe(true);
    expect(t.startsWith('Hello-')).toBe(true);
  });

  it('agrees with a list-based reference on random words', () => {
    const rand = mulberry32(141);
    const t = new Trie();
    const ref = new ListTrie();
    for (let i = 0; i < 300; i++) {
      const w = randomWord(rand, 'abc', 5);
      t.insert(w);
      ref.insert(w);
    }
    for (let i = 0; i < 300; i++) {
      const q = randomWord(rand, 'abcd', 5);
      expect(t.search(q)).toBe(ref.countEq(q) > 0);
      expect(t.startsWith(q)).toBe(ref.countPrefix(q) > 0);
    }
  });
});

describe('L2 · counts, erase, and speed', () => {
  it('counts duplicates and prefixes', () => {
    const t = new Trie();
    for (const w of ['app', 'app', 'apple', 'apply', 'bat']) t.insert(w);
    expect(t.size).toBe(5);
    expect(t.countWordsEqualTo('app')).toBe(2);
    expect(t.countWordsEqualTo('ap')).toBe(0);
    expect(t.countWordsStartingWith('app')).toBe(4);
    expect(t.countWordsStartingWith('')).toBe(5);
    expect(t.countWordsStartingWith('z')).toBe(0);
  });

  it('erase removes one copy at a time and reports whether it did anything', () => {
    const t = new Trie();
    t.insert('app');
    t.insert('app');
    t.insert('apple');
    expect(t.erase('ap')).toBe(false);
    expect(t.erase('app')).toBe(true);
    expect(t.countWordsEqualTo('app')).toBe(1);
    expect(t.erase('app')).toBe(true);
    expect(t.search('app')).toBe(false);
    expect(t.erase('app')).toBe(false);
    expect(t.startsWith('app')).toBe(true); // 'apple' is still there
    expect(t.size).toBe(1);
  });

  it('after erasing the last word under a prefix, startsWith is false again', () => {
    const t = new Trie();
    t.insert('cart');
    t.insert('cat');
    t.erase('cart');
    expect(t.startsWith('car')).toBe(false);
    expect(t.startsWith('ca')).toBe(true);
    t.erase('cat');
    expect(t.startsWith('c')).toBe(false);
    expect(t.startsWith('')).toBe(false);
    expect(t.size).toBe(0);
  });

  it('agrees with the reference under random inserts and erases', () => {
    const rand = mulberry32(7);
    const t = new Trie();
    const ref = new ListTrie();
    for (let i = 0; i < 600; i++) {
      const w = randomWord(rand, 'ab', 4);
      if (rand() < 0.6) {
        t.insert(w);
        ref.insert(w);
      } else {
        expect(t.erase(w)).toBe(ref.erase(w));
      }
      const q = randomWord(rand, 'ab', 4);
      expect(t.countWordsEqualTo(q)).toBe(ref.countEq(q));
      expect(t.countWordsStartingWith(q)).toBe(ref.countPrefix(q));
    }
    expect(t.size).toBe(ref.words.length);
  });

  it('100k inserts and 100k prefix counts finish quickly (O(word length) each)', () => {
    const rand = mulberry32(99);
    const words: string[] = [];
    for (let i = 0; i < 100_000; i++) words.push(randomWord(rand, 'abcdefghij', 10));
    const start = performance.now();
    const t = new Trie();
    for (const w of words) t.insert(w);
    let total = 0;
    for (let i = 0; i < 100_000; i++) total += t.countWordsStartingWith(words[i]!.slice(0, 2));
    expect(performance.now() - start).toBeLessThan(1500);
    expect(t.size).toBe(100_000);
    expect(total).toBeGreaterThan(100_000);
  });
});

describe('L3 · autocomplete and wildcard search', () => {
  it('suggest returns up to k distinct words in lexicographic order', () => {
    const t = new Trie();
    for (const w of ['mouse', 'mobile', 'moneypot', 'monitor', 'mousepad', 'mobile', 'apple']) t.insert(w);
    expect(t.suggest('mo', 3)).toEqual(['mobile', 'moneypot', 'monitor']);
    expect(t.suggest('mou', 10)).toEqual(['mouse', 'mousepad']);
    expect(t.suggest('x', 3)).toEqual([]);
    expect(t.suggest('mo', 0)).toEqual([]);
  });

  it('suggest includes the prefix itself when it is a word, and respects erase', () => {
    const t = new Trie();
    for (const w of ['car', 'card', 'care', 'cart']) t.insert(w);
    expect(t.suggest('car', 2)).toEqual(['car', 'card']);
    t.erase('card');
    expect(t.suggest('car', 2)).toEqual(['car', 'care']);
    expect(t.suggest('', 10)).toEqual(['car', 'care', 'cart']);
  });

  it('matchPattern treats "." as any single character', () => {
    const t = new Trie();
    for (const w of ['bad', 'dad', 'mad']) t.insert(w);
    expect(t.matchPattern('pad')).toBe(false);
    expect(t.matchPattern('bad')).toBe(true);
    expect(t.matchPattern('.ad')).toBe(true);
    expect(t.matchPattern('b..')).toBe(true);
    expect(t.matchPattern('...')).toBe(true);
    expect(t.matchPattern('..')).toBe(false);
    expect(t.matchPattern('....')).toBe(false);
  });

  it('matchPattern only matches whole words', () => {
    const t = new Trie();
    t.insert('abc');
    expect(t.matchPattern('ab.')).toBe(true);
    expect(t.matchPattern('a.')).toBe(false);
    expect(t.matchPattern('')).toBe(false);
    t.insert('');
    expect(t.matchPattern('')).toBe(true);
  });

  it('suggest agrees with a sorted-filter reference on random data', () => {
    const rand = mulberry32(3);
    const t = new Trie();
    const all = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const w = randomWord(rand, 'abc', 5);
      t.insert(w);
      all.add(w);
    }
    const sorted = [...all].sort();
    for (const p of ['', 'a', 'ab', 'ca', 'bbb', 'cab']) {
      for (const k of [1, 3, 50]) {
        expect(t.suggest(p, k)).toEqual(sorted.filter((w) => w.startsWith(p)).slice(0, k));
      }
    }
  });
});
