import { describe, it, expect } from 'vitest';
import { ladderLength, findLadders } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomWords(rand: () => number, count: number, len: number, alphabet: string): string[] {
  const set = new Set<string>();
  while (set.size < count) {
    let w = '';
    for (let i = 0; i < len; i++) w += alphabet[Math.floor(rand() * alphabet.length)];
    set.add(w);
  }
  return [...set];
}

function differsByOne(a: string, b: string): boolean {
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++d > 1) return false;
  return d === 1;
}

// Brute force: compare every pair of words to find neighbours, then plain BFS.
function bruteLength(begin: string, end: string, list: string[]): number {
  if (begin === end) return 1;
  const words = [...new Set(list.filter((w) => w.length === begin.length))];
  if (!words.includes(end) || end.length !== begin.length) return 0;
  const dist = new Map<string, number>([[begin, 1]]);
  const queue = [begin];
  for (let qi = 0; qi < queue.length; qi++) {
    const u = queue[qi]!;
    for (const v of words) {
      if (!dist.has(v) && differsByOne(u, v)) {
        dist.set(v, dist.get(u)! + 1);
        if (v === end) return dist.get(v)!;
        queue.push(v);
      }
    }
  }
  return 0;
}

// Brute force for L3: DFS over every simple path of exactly the shortest length.
function bruteAll(begin: string, end: string, list: string[]): string[][] {
  const best = bruteLength(begin, end, list);
  if (best === 0) return [];
  if (best === 1) return [[begin]];
  const words = [...new Set(list.filter((w) => w.length === begin.length))];
  const out: string[][] = [];
  const path = [begin];
  const dfs = (u: string) => {
    if (path.length === best) { if (u === end) out.push([...path]); return; }
    for (const v of words) {
      if (!path.includes(v) && differsByOne(u, v)) { path.push(v); dfs(v); path.pop(); }
    }
  };
  dfs(begin);
  return out.map((p) => p.join(' ')).sort().map((s) => s.split(' '));
}

const CLASSIC = ['hot', 'dot', 'dog', 'lot', 'log', 'cog'];

describe('L1 · shortest ladder length', () => {
  it('solves the classic example', () => {
    expect(ladderLength('hit', 'cog', CLASSIC)).toBe(5); // hit hot dot dog cog
  });

  it('returns 0 when the end word is not in the list', () => {
    expect(ladderLength('hit', 'cog', ['hot', 'dot', 'dog', 'lot', 'log'])).toBe(0);
  });

  it('returns 0 when there is no path, and 2 for a single step', () => {
    expect(ladderLength('abc', 'xyz', ['xyz', 'abd'])).toBe(0);
    expect(ladderLength('a', 'c', ['a', 'b', 'c'])).toBe(2);
  });

  it('handles begin equal to end, mismatched lengths and duplicate words', () => {
    expect(ladderLength('same', 'same', [])).toBe(1);
    expect(ladderLength('ab', 'abc', ['abc'])).toBe(0);
    expect(ladderLength('hit', 'hot', ['hot', 'hot', 'hit', 'hoot'])).toBe(2);
  });

  it('matches a pairwise brute force on 300 random dictionaries', () => {
    const rand = mulberry32(103);
    for (let t = 0; t < 300; t++) {
      const words = randomWords(rand, 2 + Math.floor(rand() * 25), 3, 'abc');
      const begin = randomWords(rand, 1, 3, 'abc')[0]!;
      const end = words[Math.floor(rand() * words.length)]!;
      expect(ladderLength(begin, end, words)).toBe(bruteLength(begin, end, words));
    }
  });
});

describe('L2 · fast on a large dictionary', () => {
  it('50,000 six-letter words: well under the time limit (pairwise comparison would not be)', () => {
    const rand = mulberry32(2024);
    const words = randomWords(rand, 50_000, 6, 'abcdefgh');
    const start = performance.now();
    const got = ladderLength(words[0]!, words[1]!, words);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(got).toBe(7);
  });

  it('finds a long forced chain of 200 steps', () => {
    // aaaa.. -> change one letter at a time along a fixed path through a 100-letter word.
    const words: string[] = [];
    const n = 100;
    let w = 'a'.repeat(n);
    for (let i = 0; i < n; i++) {
      w = w.slice(0, i) + 'b' + w.slice(i + 1);
      words.push(w);
    }
    for (let i = 0; i < n; i++) {
      w = w.slice(0, i) + 'c' + w.slice(i + 1);
      words.push(w);
    }
    const start = performance.now();
    expect(ladderLength('a'.repeat(n), 'c'.repeat(n), words)).toBe(2 * n + 1);
    expect(performance.now() - start).toBeLessThan(1500);
  });

  it('is unaffected by many words of other lengths', () => {
    const rand = mulberry32(8);
    const noise = randomWords(rand, 20_000, 5, 'abcdefghij');
    expect(ladderLength('hit', 'cog', [...noise, ...CLASSIC])).toBe(5);
  });

  it('matches brute force on 30 larger random dictionaries', () => {
    const rand = mulberry32(31);
    for (let t = 0; t < 30; t++) {
      const words = randomWords(rand, 150, 4, 'abcd');
      const begin = words[0]!;
      const end = words[1 + Math.floor(rand() * 149)]!;
      expect(ladderLength(begin, end, words)).toBe(bruteLength(begin, end, words));
    }
  });
});

describe('L3 · all shortest ladders', () => {
  it('returns both shortest ladders of the classic example, sorted', () => {
    expect(findLadders('hit', 'cog', CLASSIC)).toEqual([
      ['hit', 'hot', 'dot', 'dog', 'cog'],
      ['hit', 'hot', 'lot', 'log', 'cog'],
    ]);
  });

  it('returns [] when there is no ladder', () => {
    expect(findLadders('hit', 'cog', ['hot', 'dot', 'dog', 'lot', 'log'])).toEqual([]);
    expect(findLadders('abc', 'xyz', ['xyz'])).toEqual([]);
  });

  it('handles begin equal to end and a single step', () => {
    expect(findLadders('same', 'same', [])).toEqual([['same']]);
    expect(findLadders('a', 'c', ['b', 'c'])).toEqual([['a', 'c']]);
  });

  it('counts every way through a diamond-shaped word graph', () => {
    // aa -> {ba, ab} -> bb, and every path is length 3.
    expect(findLadders('aa', 'bb', ['ab', 'ba', 'bb'])).toEqual([
      ['aa', 'ab', 'bb'],
      ['aa', 'ba', 'bb'],
    ]);
  });

  it('matches brute-force path enumeration on 150 random dictionaries', () => {
    const rand = mulberry32(1033);
    for (let t = 0; t < 150; t++) {
      const words = randomWords(rand, 2 + Math.floor(rand() * 14), 3, 'abc');
      const begin = randomWords(rand, 1, 3, 'abc')[0]!;
      const end = words[Math.floor(rand() * words.length)]!;
      expect(findLadders(begin, end, words)).toEqual(bruteAll(begin, end, words));
    }
  });
});
