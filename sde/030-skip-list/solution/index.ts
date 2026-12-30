export interface SkipListOptions<K> {
  compare?: (a: K, b: K) => number;
  random?: () => number; // returns [0, 1); inject a seeded one in tests
  maxLevel?: number; // default 32
  p?: number; // chance of promoting a node one level up, default 0.5
}

interface Node<K, V> {
  key: K;
  value: V;
  next: Array<Node<K, V> | null>;
  /** span[i] = how many level-0 steps next[i] is ahead of this node (L3: rank and index). */
  span: number[];
}

const defaultCompare = <K>(a: K, b: K): number => (a < b ? -1 : a > b ? 1 : 0);

export class SkipList<K, V> {
  private readonly head: Node<K, V>;
  private readonly cmp: (a: K, b: K) => number;
  private readonly random: () => number;
  private readonly maxLevel: number;
  private readonly p: number;
  private level = 1;
  private count = 0;

  constructor(opts: SkipListOptions<K> = {}) {
    this.maxLevel = opts.maxLevel ?? 32;
    this.p = opts.p ?? 0.5;
    if (!Number.isInteger(this.maxLevel) || this.maxLevel < 1) throw new RangeError('maxLevel must be an integer >= 1');
    if (!(this.p > 0 && this.p < 1)) throw new RangeError('p must be between 0 and 1 (exclusive)');
    this.cmp = opts.compare ?? defaultCompare;
    this.random = opts.random ?? Math.random;
    this.head = {
      key: undefined as unknown as K,
      value: undefined as unknown as V,
      next: new Array(this.maxLevel).fill(null),
      span: new Array(this.maxLevel).fill(0),
    };
  }

  get size(): number {
    return this.count;
  }

  get(key: K): V | undefined {
    const n = this.findNode(key);
    return n ? n.value : undefined;
  }

  has(key: K): boolean {
    return this.findNode(key) !== null;
  }

  set(key: K, value: V): void {
    const update = new Array<Node<K, V>>(this.maxLevel);
    const rank = new Array<number>(this.maxLevel).fill(0); // position (0 = head) of update[i]
    let x = this.head;
    for (let i = this.level - 1; i >= 0; i--) {
      rank[i] = i === this.level - 1 ? 0 : rank[i + 1]!;
      while (x.next[i] && this.cmp(x.next[i]!.key, key) < 0) {
        rank[i]! += x.span[i]!;
        x = x.next[i]!;
      }
      update[i] = x;
    }
    const existing = x.next[0];
    if (existing && this.cmp(existing.key, key) === 0) {
      existing.value = value;
      return;
    }

    const lvl = this.randomLevel();
    if (lvl > this.level) {
      for (let i = this.level; i < lvl; i++) {
        rank[i] = 0;
        update[i] = this.head;
        this.head.span[i] = this.count; // head's empty upper levels span the whole list
      }
      this.level = lvl;
    }

    const node: Node<K, V> = { key, value, next: new Array(lvl).fill(null), span: new Array(lvl).fill(0) };
    for (let i = 0; i < lvl; i++) {
      const prev = update[i]!;
      node.next[i] = prev.next[i]!;
      prev.next[i] = node;
      // rank[0] - rank[i] = steps from prev to the node just before the new one
      node.span[i] = prev.span[i]! - (rank[0]! - rank[i]!);
      prev.span[i] = rank[0]! - rank[i]! + 1;
    }
    for (let i = lvl; i < this.level; i++) update[i]!.span[i]!++; // links that now jump over one more node
    this.count++;
  }

  delete(key: K): boolean {
    const update = new Array<Node<K, V>>(this.maxLevel);
    let x = this.head;
    for (let i = this.level - 1; i >= 0; i--) {
      while (x.next[i] && this.cmp(x.next[i]!.key, key) < 0) x = x.next[i]!;
      update[i] = x;
    }
    const target = x.next[0];
    if (!target || this.cmp(target.key, key) !== 0) return false;
    for (let i = 0; i < this.level; i++) {
      const prev = update[i]!;
      if (prev.next[i] === target) {
        prev.span[i]! += target.span[i]! - 1;
        prev.next[i] = target.next[i]!;
      } else {
        prev.span[i]!--;
      }
    }
    while (this.level > 1 && this.head.next[this.level - 1] === null) {
      this.head.span[this.level - 1] = 0;
      this.level--;
    }
    this.count--;
    return true;
  }

  *[Symbol.iterator](): IterableIterator<[K, V]> {
    for (let n = this.head.next[0]; n; n = n.next[0]!) yield [n.key, n.value];
  }

  keys(): K[] {
    return [...this].map(([k]) => k);
  }

  /** Entries with from <= key < to, ascending. */
  range(from: K, to: K): Array<[K, V]> {
    const out: Array<[K, V]> = [];
    if (this.cmp(from, to) >= 0) return out;
    let x = this.head;
    for (let i = this.level - 1; i >= 0; i--) {
      while (x.next[i] && this.cmp(x.next[i]!.key, from) < 0) x = x.next[i]!;
    }
    for (let n = x.next[0]; n && this.cmp(n.key, to) < 0; n = n.next[0]!) out.push([n.key, n.value]);
    return out;
  }

  /** Number of keys strictly less than `key` (its 0-based index if present). */
  rank(key: K): number {
    let r = 0;
    let x = this.head;
    for (let i = this.level - 1; i >= 0; i--) {
      while (x.next[i] && this.cmp(x.next[i]!.key, key) < 0) {
        r += x.span[i]!;
        x = x.next[i]!;
      }
    }
    return r;
  }

  /** The entry at 0-based position `index` in key order. */
  at(index: number): [K, V] | undefined {
    if (!Number.isInteger(index) || index < 0 || index >= this.count) return undefined;
    const target = index + 1; // the head is position 0
    let traversed = 0;
    let x = this.head;
    for (let i = this.level - 1; i >= 0; i--) {
      while (x.next[i] && traversed + x.span[i]! <= target) {
        traversed += x.span[i]!;
        x = x.next[i]!;
      }
      if (traversed === target) return [x.key, x.value];
    }
    return undefined;
  }

  // ---- internals ----

  private findNode(key: K): Node<K, V> | null {
    let x = this.head;
    for (let i = this.level - 1; i >= 0; i--) {
      while (x.next[i] && this.cmp(x.next[i]!.key, key) < 0) x = x.next[i]!;
    }
    const n = x.next[0];
    return n && this.cmp(n.key, key) === 0 ? n : null;
  }

  private randomLevel(): number {
    let lvl = 1;
    while (lvl < this.maxLevel && this.random() < this.p) lvl++;
    return lvl;
  }
}
