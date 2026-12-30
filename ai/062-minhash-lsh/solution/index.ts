// Reference solution: near-duplicate detection with MinHash + LSH.

// ---------- L1 ----------

/** Lowercase, trim, and collapse runs of whitespace to one space. */
function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function shingles(text: string, k = 3): Set<string> {
  if (!Number.isInteger(k) || k < 1) throw new RangeError('k must be a positive integer');
  const chars = Array.from(normalize(text)); // code points, so emoji are one char
  const out = new Set<string>();
  if (chars.length === 0) return out;
  if (chars.length < k) {
    out.add(chars.join(''));
    return out;
  }
  for (let i = 0; i + k <= chars.length; i++) out.add(chars.slice(i, i + k).join(''));
  return out;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  let inter = 0;
  for (const x of small) if (big.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

// ---------- L2 ----------

/** FNV-1a 32-bit over UTF-16 code units. */
function fnv1a32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Murmur3 finalizer: a fast bijective 32-bit mix. */
function fmix32(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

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

export const EMPTY_SLOT = 0xffffffff;

export class MinHasher {
  private readonly salts: number[];

  constructor(readonly numHashes: number, readonly seed = 1) {
    if (!Number.isInteger(numHashes) || numHashes < 1) throw new RangeError('numHashes must be a positive integer');
    const rng = mulberry32(seed);
    this.salts = Array.from({ length: numHashes }, () => Math.floor(rng() * 4294967296) >>> 0);
  }

  signature(set: Set<string>): number[] {
    const sig = new Array<number>(this.numHashes).fill(EMPTY_SLOT);
    for (const item of set) {
      const base = fnv1a32(item); // hash the string once, then derive numHashes hashes from it
      for (let i = 0; i < this.numHashes; i++) {
        const h = fmix32((base ^ this.salts[i]!) >>> 0);
        if (h < sig[i]!) sig[i] = h;
      }
    }
    return sig;
  }

  static estimate(a: number[], b: number[]): number {
    if (a.length !== b.length || a.length === 0) throw new RangeError('signatures must have the same non-zero length');
    let same = 0;
    for (let i = 0; i < a.length; i++) if (a[i] === b[i]) same++;
    return same / a.length;
  }
}

// ---------- L3 ----------

export class LSHIndex {
  readonly bands: number;
  readonly rows: number;
  private readonly buckets = new Map<string, Set<string>>();
  private readonly ids = new Set<string>();

  constructor(opts: { bands: number; rows: number }) {
    const { bands, rows } = opts;
    if (!Number.isInteger(bands) || bands < 1 || !Number.isInteger(rows) || rows < 1) {
      throw new RangeError('bands and rows must be positive integers');
    }
    this.bands = bands;
    this.rows = rows;
  }

  get size(): number {
    return this.ids.size;
  }

  private bandKeys(signature: number[]): string[] {
    if (signature.length !== this.bands * this.rows) {
      throw new RangeError(`signature length must be bands * rows = ${this.bands * this.rows}`);
    }
    const keys: string[] = [];
    for (let b = 0; b < this.bands; b++) {
      // band index in the key so equal rows in different bands don't collide
      keys.push(`${b}:${signature.slice(b * this.rows, (b + 1) * this.rows).join(',')}`);
    }
    return keys;
  }

  add(id: string, signature: number[]): void {
    if (this.ids.has(id)) throw new Error(`duplicate id: ${id}`);
    const keys = this.bandKeys(signature);
    this.ids.add(id);
    for (const k of keys) {
      let bucket = this.buckets.get(k);
      if (!bucket) this.buckets.set(k, (bucket = new Set()));
      bucket.add(id);
    }
  }

  candidates(signature: number[], excludeId?: string): string[] {
    const out = new Set<string>();
    for (const k of this.bandKeys(signature)) {
      for (const id of this.buckets.get(k) ?? []) if (id !== excludeId) out.add(id);
    }
    return [...out].sort();
  }

  /** Similarity where the S-curve is steepest: about (1/b)^(1/r). */
  static threshold(bands: number, rows: number): number {
    return Math.pow(1 / bands, 1 / rows);
  }

  /** Chance that two docs with similarity s share at least one band. */
  static probability(s: number, bands: number, rows: number): number {
    return 1 - Math.pow(1 - Math.pow(s, rows), bands);
  }

  static chooseBandsRows(numHashes: number, target: number): { bands: number; rows: number } {
    if (!Number.isInteger(numHashes) || numHashes < 1) throw new RangeError('numHashes must be a positive integer');
    if (!(target > 0 && target < 1)) throw new RangeError('target must be between 0 and 1');
    let best = { bands: numHashes, rows: 1 };
    let bestErr = Infinity;
    for (let rows = 1; rows <= numHashes; rows++) {
      if (numHashes % rows !== 0) continue;
      const bands = numHashes / rows;
      const err = Math.abs(LSHIndex.threshold(bands, rows) - target);
      if (err < bestErr - 1e-12) {
        bestErr = err;
        best = { bands, rows };
      }
    }
    return best;
  }
}

/** Convenience: all near-duplicate pairs among docs, verified with estimated Jaccard. */
export function findNearDuplicates(
  docs: Record<string, string>,
  opts: { numHashes: number; bands: number; rows: number; minSimilarity: number; k?: number; seed?: number },
): Array<[string, string, number]> {
  const hasher = new MinHasher(opts.numHashes, opts.seed ?? 1);
  const index = new LSHIndex({ bands: opts.bands, rows: opts.rows });
  const sigs = new Map<string, number[]>();
  for (const id of Object.keys(docs).sort()) {
    const sig = hasher.signature(shingles(docs[id]!, opts.k ?? 3));
    sigs.set(id, sig);
    index.add(id, sig);
  }
  const pairs: Array<[string, string, number]> = [];
  for (const [id, sig] of sigs) {
    for (const other of index.candidates(sig, id)) {
      if (other <= id) continue; // each pair once, ordered
      const sim = MinHasher.estimate(sig, sigs.get(other)!);
      if (sim >= opts.minSimilarity) pairs.push([id, other, sim]);
    }
  }
  return pairs.sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1));
}
