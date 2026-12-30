export interface ItemCount {
  item: string;
  count: number;
}

/** Ranking order: higher count first, then item name ascending. */
function better(a: ItemCount, b: ItemCount): boolean {
  return a.count !== b.count ? a.count > b.count : a.item < b.item;
}

function checkCount(count: number): void {
  if (!Number.isInteger(count) || count < 1) throw new RangeError('count must be a positive integer');
}

/** Min-heap where the root is the *worst* of the current top k. */
class WorstFirstHeap {
  readonly items: ItemCount[] = [];

  get size(): number {
    return this.items.length;
  }

  peek(): ItemCount | undefined {
    return this.items[0];
  }

  push(x: ItemCount): void {
    const a = this.items;
    a.push(x);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!better(a[p]!, a[i]!)) break;
      [a[p], a[i]] = [a[i]!, a[p]!];
      i = p;
    }
  }

  replaceTop(x: ItemCount): void {
    const a = this.items;
    a[0] = x;
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let worst = i;
      if (l < a.length && better(a[worst]!, a[l]!)) worst = l;
      if (r < a.length && better(a[worst]!, a[r]!)) worst = r;
      if (worst === i) return;
      [a[worst], a[i]] = [a[i]!, a[worst]!];
      i = worst;
    }
  }
}

/** O(n log k): keep a heap of the k best seen so far. */
function topKFromCounts(counts: Map<string, number>, k: number): ItemCount[] {
  if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
  if (k === 0) return [];
  const heap = new WorstFirstHeap();
  for (const [item, count] of counts) {
    const x = { item, count };
    if (heap.size < k) heap.push(x);
    else if (better(x, heap.peek()!)) heap.replaceTop(x);
  }
  return heap.items.sort((a, b) => (better(a, b) ? -1 : 1));
}

export class HeavyHitters {
  private readonly counts = new Map<string, number>();

  add(item: string, count = 1): void {
    checkCount(count);
    this.counts.set(item, (this.counts.get(item) ?? 0) + count);
  }

  count(item: string): number {
    return this.counts.get(item) ?? 0;
  }

  topK(k: number): ItemCount[] {
    return topKFromCounts(this.counts, k);
  }
}

// ---------- L2: Count-Min Sketch ----------

/** 32-bit FNV-1a with a seed mixed in, so every row gets a different hash. */
function hash(item: string, seed: number): number {
  let h = (0x811c9dc5 ^ Math.imul(seed + 1, 0x9e3779b1)) >>> 0;
  for (let i = 0; i < item.length; i++) {
    h ^= item.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // final avalanche so nearby strings spread out
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0;
}

export class CountMinSketch {
  readonly width: number;
  readonly depth: number;
  private readonly rows: Uint32Array[];
  private total = 0;

  constructor(opts: { width: number; depth: number }) {
    const { width, depth } = opts;
    if (!Number.isInteger(width) || width < 1) throw new RangeError('width must be a positive integer');
    if (!Number.isInteger(depth) || depth < 1) throw new RangeError('depth must be a positive integer');
    this.width = width;
    this.depth = depth;
    this.rows = Array.from({ length: depth }, () => new Uint32Array(width));
  }

  /** width = ceil(e / epsilon), depth = ceil(ln(1 / delta)). */
  static fromError(epsilon: number, delta: number): CountMinSketch {
    if (!(epsilon > 0 && epsilon < 1) || !(delta > 0 && delta < 1)) {
      throw new RangeError('epsilon and delta must be between 0 and 1');
    }
    return new CountMinSketch({ width: Math.ceil(Math.E / epsilon), depth: Math.ceil(Math.log(1 / delta)) });
  }

  get totalCount(): number {
    return this.total;
  }

  add(item: string, count = 1): void {
    checkCount(count);
    this.total += count;
    for (let r = 0; r < this.depth; r++) this.rows[r]![hash(item, r) % this.width]! += count;
  }

  /** Never below the true count; usually close to it. */
  estimate(item: string): number {
    let min = Infinity;
    for (let r = 0; r < this.depth; r++) min = Math.min(min, this.rows[r]![hash(item, r) % this.width]!);
    return min;
  }

  merge(other: CountMinSketch): void {
    if (other.width !== this.width || other.depth !== this.depth) {
      throw new Error('cannot merge sketches with different dimensions');
    }
    for (let r = 0; r < this.depth; r++) {
      const mine = this.rows[r]!;
      const theirs = other.rows[r]!;
      for (let c = 0; c < this.width; c++) mine[c]! += theirs[c]!;
    }
    this.total += other.total;
  }
}

// ---------- L3: sliding window ----------

interface Event {
  t: number;
  item: string;
  count: number;
}

export class SlidingTopK {
  private readonly windowMs: number;
  private readonly now: () => number;
  private readonly counts = new Map<string, number>();
  private readonly events: Event[] = [];
  private head = 0; // index of the oldest live event; avoids O(n) shift()

  constructor(opts: { windowMs: number; now?: () => number }) {
    if (!(opts.windowMs > 0)) throw new RangeError('windowMs must be > 0');
    this.windowMs = opts.windowMs;
    this.now = opts.now ?? Date.now;
  }

  add(item: string, count = 1): void {
    checkCount(count);
    this.expire();
    this.events.push({ t: this.now(), item, count });
    this.counts.set(item, (this.counts.get(item) ?? 0) + count);
  }

  count(item: string): number {
    this.expire();
    return this.counts.get(item) ?? 0;
  }

  /** Number of distinct items with a live event. */
  get size(): number {
    this.expire();
    return this.counts.size;
  }

  topK(k: number): ItemCount[] {
    this.expire();
    return topKFromCounts(this.counts, k);
  }

  // An event at time t is live while now - t < windowMs.
  private expire(): void {
    const cutoff = this.now() - this.windowMs;
    while (this.head < this.events.length && this.events[this.head]!.t <= cutoff) {
      const e = this.events[this.head++]!;
      const left = this.counts.get(e.item)! - e.count;
      if (left === 0) this.counts.delete(e.item);
      else this.counts.set(e.item, left);
    }
    // Compact once the dead prefix is large, so memory stays proportional to live events.
    if (this.head > 1024 && this.head * 2 > this.events.length) {
      this.events.splice(0, this.head);
      this.head = 0;
    }
  }
}
