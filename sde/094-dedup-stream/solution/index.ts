// ---------- L1: exact dedupe ----------

export class ExactDeduper {
  private readonly seen = new Set<string>();

  /** true the first time an id is seen, false afterwards. */
  accept(id: string): boolean {
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    return true;
  }

  get size(): number {
    return this.seen.size;
  }
}

/** Keeps the first item for each key, in input order. */
export function dedupe<T>(items: Iterable<T>, keyOf: (item: T) => string): T[] {
  const d = new ExactDeduper();
  const out: T[] = [];
  for (const item of items) if (d.accept(keyOf(item))) out.push(item);
  return out;
}

// ---------- L2: time window with a memory bound ----------

export interface WindowDeduperOptions {
  windowMs: number;
  maxKeys: number;
  now: () => number;
}

export class WindowDeduper {
  // Insertion order == acceptance time order, so the oldest entry is always first.
  private readonly firstSeen = new Map<string, number>();
  private readonly windowMs: number;
  private readonly maxKeys: number;
  private readonly now: () => number;
  private forced = 0;

  constructor(opts: WindowDeduperOptions) {
    if (!(opts.windowMs > 0)) throw new RangeError('windowMs must be > 0');
    if (!Number.isInteger(opts.maxKeys) || opts.maxKeys < 1) throw new RangeError('maxKeys must be an integer >= 1');
    this.windowMs = opts.windowMs;
    this.maxKeys = opts.maxKeys;
    this.now = opts.now;
  }

  accept(id: string): boolean {
    const t = this.now();
    this.expire(t);
    if (this.firstSeen.has(id)) return false; // duplicates do not extend the window
    this.firstSeen.set(id, t);
    if (this.firstSeen.size > this.maxKeys) {
      const oldest = this.firstSeen.keys().next().value as string;
      this.firstSeen.delete(oldest);
      this.forced++;
    }
    return true;
  }

  get size(): number {
    this.expire(this.now());
    return this.firstSeen.size;
  }

  /** Keys dropped early because of maxKeys. Each one could let a duplicate through. */
  get forcedEvictions(): number {
    return this.forced;
  }

  private expire(t: number): void {
    for (const [id, seenAt] of this.firstSeen) {
      if (seenAt + this.windowMs > t) break; // everything after this is newer
      this.firstSeen.delete(id);
    }
  }
}

// ---------- L3: Bloom filters with rotating windows ----------

/** FNV-1a, 32-bit. */
function fnv1a(s: string, seed: number): number {
  let h = 0x811c9dc5 ^ seed;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export class BloomFilter {
  readonly bits: number;
  readonly hashes: number;
  private readonly data: Uint8Array;

  constructor(bits: number, hashes: number) {
    if (!Number.isInteger(bits) || bits < 1) throw new RangeError('bits must be an integer >= 1');
    if (!Number.isInteger(hashes) || hashes < 1) throw new RangeError('hashes must be an integer >= 1');
    this.bits = bits;
    this.hashes = hashes;
    this.data = new Uint8Array(Math.ceil(bits / 8));
  }

  /** m = -n ln p / (ln 2)^2, k = (m / n) ln 2 */
  static optimal(expectedItems: number, falsePositiveRate: number): { bits: number; hashes: number } {
    if (!(expectedItems >= 1)) throw new RangeError('expectedItems must be >= 1');
    if (!(falsePositiveRate > 0 && falsePositiveRate < 1)) throw new RangeError('falsePositiveRate must be in (0, 1)');
    const bits = Math.ceil((-expectedItems * Math.log(falsePositiveRate)) / Math.LN2 ** 2);
    const hashes = Math.max(1, Math.round((bits / expectedItems) * Math.LN2));
    return { bits, hashes };
  }

  add(key: string): void {
    for (const i of this.positions(key)) this.data[i >> 3]! |= 1 << (i & 7);
  }

  has(key: string): boolean {
    for (const i of this.positions(key)) if ((this.data[i >> 3]! & (1 << (i & 7))) === 0) return false;
    return true;
  }

  // Double hashing (Kirsch–Mitzenmacher): k positions from two hashes.
  private positions(key: string): number[] {
    const h1 = fnv1a(key, 0);
    const h2 = fnv1a(key, 0x5bd1e995) | 1; // odd, so it never collapses to one position
    const out: number[] = [];
    for (let i = 0; i < this.hashes; i++) out.push((h1 + Math.imul(i, h2)) >>> 0);
    return out.map((h) => h % this.bits);
  }
}

export interface RotatingBloomOptions {
  windowMs: number;
  expectedPerWindow: number;
  falsePositiveRate: number;
  now: () => number;
}

/**
 * Two Bloom filters: `current` (this window) and `previous` (the one before).
 * An id seen at time t is always rejected until t + windowMs, and is forgotten by t + 2 * windowMs.
 */
export class RotatingBloomDeduper {
  private current: BloomFilter;
  private previous: BloomFilter;
  private epoch: number;
  private readonly size: { bits: number; hashes: number };
  private readonly windowMs: number;
  private readonly now: () => number;

  constructor(opts: RotatingBloomOptions) {
    if (!(opts.windowMs > 0)) throw new RangeError('windowMs must be > 0');
    this.size = BloomFilter.optimal(opts.expectedPerWindow, opts.falsePositiveRate);
    this.windowMs = opts.windowMs;
    this.now = opts.now;
    this.current = this.fresh();
    this.previous = this.fresh();
    this.epoch = Math.floor(this.now() / this.windowMs);
  }

  accept(id: string): boolean {
    this.rotate();
    if (this.current.has(id) || this.previous.has(id)) return false;
    this.current.add(id);
    return true;
  }

  /** Total bits held, for both filters. Constant, whatever the traffic. */
  memoryBits(): number {
    return this.size.bits * 2;
  }

  private rotate(): void {
    const e = Math.floor(this.now() / this.windowMs);
    if (e <= this.epoch) return; // same window, or the clock stepped back
    if (e === this.epoch + 1) {
      this.previous = this.current;
      this.current = this.fresh();
    } else {
      // More than one window passed: everything is too old to matter.
      this.previous = this.fresh();
      this.current = this.fresh();
    }
    this.epoch = e;
  }

  private fresh(): BloomFilter {
    return new BloomFilter(this.size.bits, this.size.hashes);
  }
}
