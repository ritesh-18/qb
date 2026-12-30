import { describe, it, expect } from 'vitest';
import { decodeString, decodedLength, charAtDecoded } from '../src/index';

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brute force: expand the innermost group with a regex until none are left.
function bruteDecode(s: string): string {
  const inner = /(\d+)\[([a-z]*)\]/;
  while (inner.test(s)) s = s.replace(inner, (_, k: string, body: string) => body.repeat(Number(k)));
  return s;
}

// Random well-formed encoded string.
function randomEncoded(rnd: () => number, depth: number): string {
  let out = '';
  const parts = 1 + Math.floor(rnd() * 3);
  for (let p = 0; p < parts; p++) {
    if (depth > 0 && rnd() < 0.5) out += `${1 + Math.floor(rnd() * 4)}[${randomEncoded(rnd, depth - 1)}]`;
    else out += 'abc'.slice(0, 1 + Math.floor(rnd() * 3));
  }
  return out;
}

describe('L1 · decode the string', () => {
  it('solves the standard examples', () => {
    expect(decodeString('3[a]2[bc]')).toBe('aaabcbc');
    expect(decodeString('3[a2[c]]')).toBe('accaccacc');
    expect(decodeString('2[abc]3[cd]ef')).toBe('abcabccdcdcdef');
  });

  it('handles plain text, empty input and empty groups', () => {
    expect(decodeString('')).toBe('');
    expect(decodeString('leetcode')).toBe('leetcode');
    expect(decodeString('a2[]b')).toBe('ab');
  });

  it('handles multi-digit counts', () => {
    expect(decodeString('10[a]')).toBe('a'.repeat(10));
    expect(decodeString('2[x12[y]]')).toBe(('x' + 'y'.repeat(12)).repeat(2));
  });

  it('matches a brute-force reference on 300 random strings', () => {
    const rnd = mulberry32(28);
    for (let t = 0; t < 300; t++) {
      const s = randomEncoded(rnd, 3);
      expect(decodeString(s)).toBe(bruteDecode(s));
    }
  });
});

describe('L2 · decodedLength without building the string', () => {
  it('matches the length of the decoded string', () => {
    expect(decodedLength('3[a]2[bc]')).toBe(7);
    expect(decodedLength('3[a2[c]]')).toBe(9);
    expect(decodedLength('')).toBe(0);
    expect(decodedLength('a2[]b')).toBe(2);
  });

  it('agrees with decodeString on 300 random strings', () => {
    const rnd = mulberry32(2802);
    for (let t = 0; t < 300; t++) {
      const s = randomEncoded(rnd, 4);
      expect(decodedLength(s)).toBe(decodeString(s).length);
    }
  });

  it('handles lengths far too big to build (10^15)', () => {
    expect(decodedLength('1000[1000[1000[1000[1000[a]]]]]')).toBe(1e15);
    expect(decodedLength('300[ab300[c]]d')).toBe(300 * (2 + 300) + 1);
  });

  it('decodes a 1,048,576-character result quickly', () => {
    const s = '2['.repeat(20) + 'a' + ']'.repeat(20);
    const start = performance.now();
    const out = decodeString(s);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(out.length).toBe(1 << 20);
    expect(decodedLength(s)).toBe(1 << 20);
  });
});

describe('L3 · charAtDecoded', () => {
  it('returns characters of small decoded strings', () => {
    const s = '2[ab3[c]]';
    const full = 'abcccabccc';
    for (let k = 0; k < full.length; k++) expect(charAtDecoded(s, k)).toBe(full[k]);
  });

  it('throws RangeError for out-of-range indices', () => {
    expect(() => charAtDecoded('3[a]', 3)).toThrow(RangeError);
    expect(() => charAtDecoded('3[a]', -1)).toThrow(RangeError);
    expect(() => charAtDecoded('', 0)).toThrow(RangeError);
    expect(() => charAtDecoded('ab', 0.5)).toThrow(RangeError);
  });

  it('agrees with decodeString at random positions', () => {
    const rnd = mulberry32(2803);
    for (let t = 0; t < 200; t++) {
      const s = randomEncoded(rnd, 4);
      const full = decodeString(s);
      for (let q = 0; q < 5; q++) {
        const k = Math.floor(rnd() * full.length);
        expect(charAtDecoded(s, k)).toBe(full[k]);
      }
    }
  });

  it('finds characters in a string of length 10^15 without building it', () => {
    const s = 'x1000[1000[1000[1000[1000[ab]]]]]y';
    // decoded: 'x' + 'ab' repeated 10^15 times + 'y', length 2 * 10^15 + 2
    expect(charAtDecoded(s, 0)).toBe('x');
    expect(charAtDecoded(s, 1)).toBe('a');
    expect(charAtDecoded(s, 2)).toBe('b');
    expect(charAtDecoded(s, 2e15)).toBe('b');
    expect(charAtDecoded(s, 2e15 + 1)).toBe('y');
  });
});
