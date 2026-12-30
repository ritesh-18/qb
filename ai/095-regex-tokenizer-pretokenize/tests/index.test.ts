import { describe, it, expect } from 'vitest';
import { ChunkEncoder, classify, splitBasic, splitGPT } from '../src/index';

describe('L1 · split into word, number, punctuation and space chunks', () => {
  it('attaches one leading space to the next chunk', () => {
    expect(splitBasic('Hello world')).toEqual(['Hello', ' world']);
    expect(splitBasic('pay 500 now!')).toEqual(['pay', ' 500', ' now', '!']);
  });

  it('keeps extra spaces as their own chunk, leaving one for the next word', () => {
    expect(splitBasic('a   b')).toEqual(['a', '  ', ' b']);
    expect(splitBasic('end  ')).toEqual(['end', '  ']);
    expect(splitBasic('a\nb')).toEqual(['a', '\n', 'b']);
  });

  it('splits letters from digits and groups symbols', () => {
    expect(splitBasic('gpt4o...ok')).toEqual(['gpt', '4', 'o', '...', 'ok']);
    expect(splitBasic('')).toEqual([]);
  });

  it('chunks always join back to the original text', () => {
    for (const s of ['  leading', 'tabs\tand\nnewlines  ', 'x = (a+b)*2;', 'naïve café', '👋 hi']) {
      expect(splitBasic(s).join('')).toBe(s);
    }
  });

  it('ASCII classes cut non-ASCII letters out of words', () => {
    expect(splitBasic('naïve')).toEqual(['na', 'ï', 've']);
  });

  it('classifies chunks by their first non-space character', () => {
    expect([' world', '42', ' !!', '  ', '\n', 'é'].map(classify)).toEqual(['word', 'number', 'punct', 'space', 'space', 'word']);
    expect(() => classify('')).toThrow(RangeError);
  });
});

describe('L2 · contractions and Unicode letters', () => {
  it('splits English contractions off, in any case', () => {
    expect(splitGPT("I'm sure they'll go")).toEqual(['I', "'m", ' sure', ' they', "'ll", ' go']);
    expect(splitGPT("DON'T it's we've")).toEqual(['DON', "'T", ' it', "'s", ' we', "'ve"]);
  });

  it('a quote that is not a contraction is punctuation', () => {
    expect(splitGPT("rock 'n' roll")).toEqual(['rock', " '", 'n', "'", ' roll']);
  });

  it('keeps Unicode words whole, including combining marks', () => {
    expect(splitGPT('naïve café')).toEqual(['naïve', ' café']);
    expect(splitGPT('नमस्ते दुनिया')).toEqual(['नमस्ते', ' दुनिया']);
    expect(splitGPT('cafe\u0301 ok')).toEqual(['cafe\u0301', ' ok']); // e + combining acute accent
  });

  it('handles digits, emoji and mixed scripts and still round-trips', () => {
    expect(splitGPT('Room 101 👋🏽 ok')).toEqual(['Room', ' 101', ' 👋🏽', ' ok']);
    for (const s of ["Let's test: ₹1,999 नमस्ते!!  ", "  'quoted'\n\n", '']) {
      expect(splitGPT(s).join('')).toBe(s);
    }
  });
});

describe('L3 · byte fallback and cached word encodings', () => {
  const vocab = ['hello', ' world', 'he', 'll', 'o', ' w', ' ha', 'ha'];
  // ids:         256      257      258   259  260  261    262    263

  it('encodes each chunk by greedy longest match', () => {
    const e = new ChunkEncoder(vocab);
    expect(e.encode('hello world')).toEqual([256, 257]);
    expect(e.encodeChunk('hell')).toEqual([258, 259]);
    expect(e.count('hello world')).toBe(2);
  });

  it('falls back to UTF-8 bytes for characters the vocab does not cover', () => {
    const e = new ChunkEncoder(vocab);
    expect(e.encodeChunk('help')).toEqual([258, 108, 112]);
    expect(e.encodeChunk('👋')).toEqual([240, 159, 145, 139]);
    expect(e.encode('')).toEqual([]);
  });

  it('decode is the exact inverse, including multi-byte text', () => {
    const e = new ChunkEncoder(vocab);
    for (const s of ['hello world', 'héllo 👋 नमस्ते', "they'll say hello"]) {
      expect(e.decode(e.encode(s))).toBe(s);
    }
    expect(() => e.decode([256 + vocab.length])).toThrow(RangeError);
  });

  it('caches encodings per chunk', () => {
    const e = new ChunkEncoder(vocab);
    expect(e.encode('ha ha ha')).toEqual([263, 262, 262]);
    expect(e.cacheStats()).toEqual({ hits: 1, misses: 2, size: 2 });
    e.encode('ha');
    expect(e.cacheStats()).toEqual({ hits: 2, misses: 2, size: 2 });
  });

  it('evicts the oldest cache entry when the cache is full', () => {
    const e = new ChunkEncoder(vocab, { cacheSize: 2 });
    e.encode('a b c'); // chunks 'a', ' b', ' c'
    expect(e.cacheStats().size).toBe(2);
    e.encode('a'); // 'a' was evicted
    expect(e.cacheStats()).toEqual({ hits: 0, misses: 4, size: 2 });
  });

  it('rejects bad vocab and cache size', () => {
    expect(() => new ChunkEncoder(['a', 'a'])).toThrow(RangeError);
    expect(() => new ChunkEncoder(['a', ''])).toThrow(RangeError);
    expect(() => new ChunkEncoder(['a'], { cacheSize: 0 })).toThrow(RangeError);
  });

  it('is fast on repeated text thanks to the cache', () => {
    const e = new ChunkEncoder(vocab);
    const text = 'hello world ha ha '.repeat(5000);
    const t0 = performance.now();
    expect(e.count(text)).toBeGreaterThan(0);
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});
