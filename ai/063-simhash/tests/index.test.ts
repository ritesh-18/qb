import { describe, it, expect } from 'vitest';
import { fnv1a64, tokenize, simhash, hammingDistance, isNearDuplicate, SimHashIndex } from '../src/index';

const BASE =
  'Customers can return any product within thirty days of delivery for a full refund. ' +
  'The item must be unused and in its original packaging. Refunds are processed to the original ' +
  'payment method within five to seven working days after we receive the returned item at our warehouse.';
const EDITED = BASE.replace('five to seven', 'five to eight');
const OTHER =
  'Our cricket academy runs weekend batting and bowling camps for children aged eight to sixteen, ' +
  'with certified coaches, video analysis, fitness sessions and a friendly match at the end of every month.';

// small seeded RNG for random 64-bit hashes
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
}
const rand64 = (r: () => number) => (BigInt(r()) << 32n) | BigInt(r());

describe('L1 · 64-bit simhash', () => {
  it('fnv1a64 matches the reference values', () => {
    expect(fnv1a64('')).toBe(0xcbf29ce484222325n);
    expect(fnv1a64('a')).toBe(0xaf63dc4c8601ec8cn);
  });

  it('tokenize lowercases and keeps letters and digits, including Hindi', () => {
    expect(tokenize('Hello, World! 42x')).toEqual(['hello', 'world', '42x']);
    expect(tokenize('नमस्ते दुनिया')).toHaveLength(2);
    expect(tokenize('  ...  ')).toEqual([]);
  });

  it('simhash of a single token is that token’s hash; empty text is 0n', () => {
    expect(simhash('refund')).toBe(fnv1a64('refund'));
    expect(simhash('Refund!!')).toBe(fnv1a64('refund'));
    expect(simhash('')).toBe(0n);
  });

  it('is an unsigned 64-bit value, independent of word order and case', () => {
    const h = simhash(BASE);
    expect(h >= 0n && h < 1n << 64n).toBe(true);
    expect(simhash('alpha beta gamma')).toBe(simhash('GAMMA alpha Beta'));
  });

  it('uses word counts as weights', () => {
    // "b" repeated three times outweighs "a" once, so the result equals hash("b")
    expect(simhash('a b b b')).toBe(fnv1a64('b'));
  });
});

describe('L2 · Hamming distance and near-duplicates', () => {
  it('counts differing bits', () => {
    expect(hammingDistance(0n, 0n)).toBe(0);
    expect(hammingDistance(0b1011n, 0b0001n)).toBe(2);
    expect(hammingDistance(0n, (1n << 64n) - 1n)).toBe(64);
  });

  it('rejects values outside unsigned 64-bit', () => {
    expect(() => hammingDistance(-1n, 0n)).toThrow(RangeError);
    expect(() => hammingDistance(0n, 1n << 64n)).toThrow(RangeError);
  });

  it('a one-word edit stays close; unrelated text is far', () => {
    const near = hammingDistance(simhash(BASE), simhash(EDITED));
    const far = hammingDistance(simhash(BASE), simhash(OTHER));
    expect(near).toBeLessThanOrEqual(6);
    expect(far).toBeGreaterThan(15);
  });

  it('isNearDuplicate uses an inclusive threshold, default 3', () => {
    expect(isNearDuplicate(0b111n, 0n)).toBe(true);
    expect(isNearDuplicate(0b1111n, 0n)).toBe(false);
    expect(isNearDuplicate(0b1111n, 0n, 4)).toBe(true);
  });
});

describe('L3 · index by bit blocks', () => {
  it('finds hashes within maxDistance, sorted by distance then id', () => {
    const idx = new SimHashIndex(3);
    const h = 0x0123456789abcdefn;
    idx.add('exact', h);
    idx.add('two-off', h ^ 0b11n);
    idx.add('b-one-off', h ^ (1n << 40n));
    idx.add('a-one-off', h ^ (1n << 63n));
    idx.add('far', h ^ 0xffffn);
    expect(idx.query(h)).toEqual([
      { id: 'exact', distance: 0 },
      { id: 'a-one-off', distance: 1 },
      { id: 'b-one-off', distance: 1 },
      { id: 'two-off', distance: 2 },
    ]);
    expect(idx.size).toBe(5);
  });

  it('finds a match whose differing bits are spread across blocks', () => {
    const idx = new SimHashIndex(3);
    const h = rand64(mulberry32(9));
    const flipped = h ^ (1n << 0n) ^ (1n << 20n) ^ (1n << 45n); // 3 bits in 3 different blocks
    idx.add('x', flipped);
    expect(idx.query(h)).toEqual([{ id: 'x', distance: 3 }]);
  });

  it('checks far fewer candidates than the index size', () => {
    const r = mulberry32(1);
    const idx = new SimHashIndex(3);
    const all: bigint[] = [];
    for (let i = 0; i < 2000; i++) {
      const h = rand64(r);
      all.push(h);
      idx.add(`doc${i}`, h);
    }
    const target = all[1234]! ^ (1n << 5n);
    const res = idx.query(target);
    expect(res[0]).toEqual({ id: 'doc1234', distance: 1 });
    expect(idx.lastQueryCandidates).toBeLessThan(50);
  });

  it('validates configuration, ids and hashes', () => {
    expect(() => new SimHashIndex(3, 3)).toThrow(RangeError); // needs more blocks than maxDistance
    expect(() => new SimHashIndex(-1)).toThrow(RangeError);
    const idx = new SimHashIndex(2, 5); // uneven block widths are fine
    idx.add('a', 5n);
    expect(() => idx.add('a', 6n)).toThrow(/duplicate/);
    expect(() => idx.add('b', -5n)).toThrow(RangeError);
    expect(idx.query(5n ^ (1n << 63n))).toEqual([{ id: 'a', distance: 1 }]);
  });

  it('works end to end on text', () => {
    const idx = new SimHashIndex(6, 8);
    idx.add('policy', simhash(BASE));
    idx.add('cricket', simhash(OTHER));
    expect(idx.query(simhash(EDITED)).map((m) => m.id)).toEqual(['policy']);
  });
});
