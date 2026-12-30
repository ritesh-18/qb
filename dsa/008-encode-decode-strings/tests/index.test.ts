import { describe, it, expect } from 'vitest';
import { encode, decode, StreamDecoder } from '../src/index';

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
const ALPHABET = ['a', 'b', '#', '0', '1', '9', ' ', '\n', ',', '😀', 'é'];
const randStr = (rng: () => number, maxLen: number) =>
  Array.from({ length: randInt(rng, 0, maxLen) }, () => ALPHABET[randInt(rng, 0, ALPHABET.length - 1)]!).join('');
const randList = (rng: () => number) => Array.from({ length: randInt(rng, 0, 8) }, () => randStr(rng, 6));

/** Feeds `encoded` to a fresh decoder in the given chunk sizes and collects the output. */
function streamAll(encoded: string, cuts: number[]): string[] {
  const d = new StreamDecoder();
  const out: string[] = [];
  let prev = 0;
  for (const c of [...cuts, encoded.length]) {
    out.push(...d.push(encoded.slice(prev, c)));
    prev = c;
  }
  d.end();
  return out;
}

describe('L1 · length-prefixed encoding', () => {
  it('encodes in the exact format', () => {
    expect(encode(['ab', ''])).toBe('2#ab0#');
    expect(encode(['a#b', '12'])).toBe('3#a#b2#12');
    expect(encode(['x'.repeat(12)])).toBe('12#' + 'x'.repeat(12));
  });

  it('handles the empty list and empty strings', () => {
    expect(encode([])).toBe('');
    expect(decode('')).toEqual([]);
    expect(decode(encode(['']))).toEqual(['']);
    expect(decode(encode(['', '', '']))).toEqual(['', '', '']);
  });

  it('round-trips strings that contain the separator and digits', () => {
    const list = ['#', '3#abc', '12', '0#', '##', '1#1#1#'];
    expect(decode(encode(list))).toEqual(list);
  });

  it('round-trips emoji, accents and newlines', () => {
    const list = ['😀', 'café', 'line1\nline2', '\u0000', 'नमस्ते'];
    expect(encode(['😀'])).toBe('2#😀');
    expect(decode(encode(list))).toEqual(list);
  });

  it('round-trips 300 random lists', () => {
    const rng = mulberry32(81);
    for (let t = 0; t < 300; t++) {
      const list = randList(rng);
      expect(decode(encode(list))).toEqual(list);
    }
  });
});

describe('L2 · linear time and strict validation', () => {
  it('rejects a length without a #', () => {
    expect(() => decode('3abc')).toThrow(SyntaxError);
    expect(() => decode('12')).toThrow(SyntaxError);
  });

  it('rejects lengths that are not plain digits', () => {
    expect(() => decode('x#')).toThrow(SyntaxError);
    expect(() => decode('-1#')).toThrow(SyntaxError);
    expect(() => decode('+1#a')).toThrow(SyntaxError);
    expect(() => decode('#')).toThrow(SyntaxError);
    expect(() => decode('1#a?')).toThrow(SyntaxError);
  });

  it('rejects a length that runs past the end, and accepts leading zeros', () => {
    expect(() => decode('5#abc')).toThrow(SyntaxError);
    expect(() => decode('1#a1#')).toThrow(SyntaxError);
    expect(decode('02#ab')).toEqual(['ab']);
  });

  it('decodes 100k strings quickly', () => {
    const rng = mulberry32(82);
    const list = Array.from({ length: 100_000 }, () => randStr(rng, 20));
    const encoded = encode(list);
    const start = performance.now();
    const back = decode(encoded);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(back.length).toBe(100_000);
    expect(back[99_999]).toBe(list[99_999]);
    expect(back[31_337]).toBe(list[31_337]);
  });
});

describe('L3 · streaming decoder', () => {
  it('returns strings as they complete', () => {
    const d = new StreamDecoder();
    expect(d.push('3#ab')).toEqual([]);
    expect(d.push('c1')).toEqual(['abc']);
    expect(d.push('#z0#')).toEqual(['z', '']);
    expect(() => d.end()).not.toThrow();
  });

  it('handles a split at every possible position', () => {
    const list = ['ab', '', '#1#', '😀', 'x'.repeat(11)];
    const encoded = encode(list);
    for (let cut = 0; cut <= encoded.length; cut++) expect(streamAll(encoded, [cut])).toEqual(list);
  });

  it('handles random lists cut into random chunks', () => {
    const rng = mulberry32(83);
    for (let t = 0; t < 200; t++) {
      const list = randList(rng);
      const encoded = encode(list);
      const cuts = Array.from({ length: randInt(rng, 0, 6) }, () => randInt(rng, 0, encoded.length)).sort((a, b) => a - b);
      expect(streamAll(encoded, cuts)).toEqual(list);
    }
  });

  it('throws SyntaxError on bad data and on an unfinished stream', () => {
    expect(() => new StreamDecoder().push('a#')).toThrow(SyntaxError);
    expect(() => new StreamDecoder().push('#')).toThrow(SyntaxError);
    const d1 = new StreamDecoder();
    d1.push('3#ab');
    expect(() => d1.end()).toThrow(SyntaxError);
    const d2 = new StreamDecoder();
    d2.push('12');
    expect(() => d2.end()).toThrow(SyntaxError);
  });

  it('handles a 200k-character string pushed one character at a time', () => {
    const big = 'q'.repeat(200_000);
    const encoded = encode([big, 'end']);
    const d = new StreamDecoder();
    const out: string[] = [];
    const start = performance.now();
    for (let i = 0; i < encoded.length; i++) out.push(...d.push(encoded[i]!));
    d.end();
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out.length).toBe(2);
    expect(out[0]!.length).toBe(200_000);
    expect(out[1]).toBe('end');
  });
});
