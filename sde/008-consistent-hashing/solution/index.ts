/**
 * 32-bit FNV-1a, followed by the MurmurHash3 finaliser ("fmix32").
 * FNV-1a alone mixes poorly for short, similar strings like "node-a#1", "node-a#2",
 * which would bunch virtual nodes together on the ring. The finaliser spreads them out.
 */
export function hash32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export interface HashRingOptions {
  virtualNodes?: number; // L2, points per physical node, default 1
  hash?: (input: string) => number; // default hash32
}

interface Point {
  hash: number;
  node: string;
}

/** Keys whose owner differs between two assignments (keys taken from `before`, in its order). */
export function movedKeys(before: Map<string, string | undefined>, after: Map<string, string | undefined>): string[] {
  const out: string[] = [];
  for (const [key, owner] of before) if (after.get(key) !== owner) out.push(key);
  return out;
}

export class HashRing {
  private points: Point[] = []; // sorted by hash, then node id (for ties)
  private readonly members = new Set<string>();
  private readonly vnodes: number;
  private readonly hash: (input: string) => number;

  constructor(options: HashRingOptions = {}) {
    const v = options.virtualNodes ?? 1;
    if (!Number.isInteger(v) || v < 1) throw new RangeError('virtualNodes must be an integer >= 1');
    this.vnodes = v;
    this.hash = options.hash ?? hash32;
  }

  addNode(id: string): boolean {
    if (id === '') throw new RangeError('node id must not be empty');
    if (this.members.has(id)) return false;
    this.members.add(id);
    for (let i = 0; i < this.vnodes; i++) this.points.push({ hash: this.hash(`${id}#${i}`), node: id });
    // Simple and fine for membership changes, which are rare compared with lookups.
    this.points.sort((a, b) => a.hash - b.hash || (a.node < b.node ? -1 : a.node > b.node ? 1 : 0));
    return true;
  }

  removeNode(id: string): boolean {
    if (!this.members.delete(id)) return false;
    this.points = this.points.filter((p) => p.node !== id);
    return true;
  }

  nodes(): string[] {
    return [...this.members].sort();
  }

  getNode(key: string): string | undefined {
    if (this.points.length === 0) return undefined;
    return this.points[this.firstIndexAtOrAfter(this.hash(key))]!.node;
  }

  distribution(keys: string[]): Record<string, number> {
    const out: Record<string, number> = {};
    for (const n of this.members) out[n] = 0;
    for (const k of keys) {
      const n = this.getNode(k);
      if (n !== undefined) out[n]!++;
    }
    return out;
  }

  /** Walk clockwise from the key and collect the first n distinct physical nodes. */
  getNodes(key: string, n: number): string[] {
    if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be an integer >= 1');
    const want = Math.min(n, this.members.size);
    const out: string[] = [];
    if (want === 0) return out;
    const start = this.firstIndexAtOrAfter(this.hash(key));
    for (let i = 0; out.length < want; i++) {
      const node = this.points[(start + i) % this.points.length]!.node;
      if (!out.includes(node)) out.push(node);
    }
    return out;
  }

  assign(keys: string[]): Map<string, string | undefined> {
    const m = new Map<string, string | undefined>();
    for (const k of keys) m.set(k, this.getNode(k));
    return m;
  }

  /** Binary search for the first point with hash >= h, wrapping to 0 past the end. */
  private firstIndexAtOrAfter(h: number): number {
    let lo = 0;
    let hi = this.points.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.points[mid]!.hash < h) lo = mid + 1;
      else hi = mid;
    }
    return lo === this.points.length ? 0 : lo;
  }
}
