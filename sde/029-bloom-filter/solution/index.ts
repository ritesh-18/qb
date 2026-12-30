export interface BloomOptions {
  bits: number; // m: number of bits
  hashes: number; // k: number of hash functions
}

/** 32-bit FNV-1a with a seed, followed by a murmur-style finaliser so similar strings spread out. */
function hash32(s: string, seed: number): number {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * k positions from two hashes (Kirsch–Mitzenmacher double hashing):
 * position_i = (h1 + i * h2) mod m. As good as k independent hashes in practice.
 */
function positions(item: string, m: number, k: number): number[] {
  const h1 = hash32(item, 0);
  const h2 = hash32(item, 0x9e3779b9) | 1; // odd, so it never collapses to a single position
  const out = new Array<number>(k);
  for (let i = 0; i < k; i++) out[i] = ((h1 + Math.imul(i, h2)) >>> 0) % m;
  return out;
}

function checkOptions(opts: BloomOptions): void {
  if (!Number.isInteger(opts.bits) || opts.bits < 1) throw new RangeError('bits must be an integer >= 1');
  if (!Number.isInteger(opts.hashes) || opts.hashes < 1) throw new RangeError('hashes must be an integer >= 1');
}

export class BloomFilter {
  readonly bitCount: number;
  readonly hashCount: number;
  private readonly words: Uint32Array;
  private added = 0;

  constructor(opts: BloomOptions) {
    checkOptions(opts);
    this.bitCount = opts.bits;
    this.hashCount = opts.hashes;
    this.words = new Uint32Array(Math.ceil(opts.bits / 32));
  }

  /** Number of add() calls (duplicates included): the "n" in the false positive formula. */
  get count(): number {
    return this.added;
  }

  add(item: string): void {
    for (const p of positions(item, this.bitCount, this.hashCount)) this.words[p >>> 5]! |= 1 << (p & 31);
    this.added++;
  }

  mightContain(item: string): boolean {
    for (const p of positions(item, this.bitCount, this.hashCount)) {
      if ((this.words[p >>> 5]! & (1 << (p & 31))) === 0) return false;
    }
    return true;
  }

  /** m = -n ln p / (ln 2)^2 and k = (m / n) ln 2, rounded. */
  static optimalParams(n: number, p: number): BloomOptions {
    if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be an integer >= 1');
    if (!(p > 0 && p < 1)) throw new RangeError('p must be between 0 and 1 (exclusive)');
    const bits = Math.ceil((-n * Math.log(p)) / (Math.LN2 * Math.LN2));
    const hashes = Math.max(1, Math.round((bits / n) * Math.LN2));
    return { bits, hashes };
  }

  static forCapacity(n: number, p: number): BloomFilter {
    return new BloomFilter(BloomFilter.optimalParams(n, p));
  }

  /** (1 - e^(-k n / m))^k using the number of items added so far. */
  expectedFalsePositiveRate(): number {
    return Math.pow(1 - Math.exp((-this.hashCount * this.added) / this.bitCount), this.hashCount);
  }

  fillRatio(): number {
    let set = 0;
    for (const w of this.words) {
      let x = w;
      while (x !== 0) {
        x &= x - 1; // clear lowest set bit
        set++;
      }
    }
    return set / this.bitCount;
  }

  /** A filter containing everything in both. Both must have the same size and hash count. */
  union(other: BloomFilter): BloomFilter {
    if (other.bitCount !== this.bitCount || other.hashCount !== this.hashCount) {
      throw new Error('incompatible filters: bits and hashes must match');
    }
    const out = new BloomFilter({ bits: this.bitCount, hashes: this.hashCount });
    for (let i = 0; i < this.words.length; i++) out.words[i] = this.words[i]! | other.words[i]!;
    out.added = this.added + other.added;
    return out;
  }
}

/** Fraction of probes the filter claims to contain. Pass items you never added to measure false positives. */
export function measureFalsePositiveRate(filter: { mightContain(item: string): boolean }, probes: string[]): number {
  if (probes.length === 0) return 0;
  let hits = 0;
  for (const p of probes) if (filter.mightContain(p)) hits++;
  return hits / probes.length;
}

const MAX_COUNTER = 255;

/** Bloom filter with an 8-bit counter per slot, so items can be removed. */
export class CountingBloomFilter {
  readonly bitCount: number;
  readonly hashCount: number;
  private readonly counters: Uint8Array;

  constructor(opts: BloomOptions) {
    checkOptions(opts);
    this.bitCount = opts.bits;
    this.hashCount = opts.hashes;
    this.counters = new Uint8Array(opts.bits);
  }

  add(item: string): void {
    for (const p of positions(item, this.bitCount, this.hashCount)) {
      if (this.counters[p]! < MAX_COUNTER) this.counters[p]!++; // saturate instead of wrapping to 0
    }
  }

  mightContain(item: string): boolean {
    for (const p of positions(item, this.bitCount, this.hashCount)) if (this.counters[p] === 0) return false;
    return true;
  }

  /** Returns false (and changes nothing) if the item is definitely absent. */
  remove(item: string): boolean {
    if (!this.mightContain(item)) return false;
    for (const p of positions(item, this.bitCount, this.hashCount)) {
      // A saturated counter has lost its true value, so it must never go down again.
      if (this.counters[p]! < MAX_COUNTER) this.counters[p]!--;
    }
    return true;
  }
}
