/** A closed interval [start, end] with start <= end. */
export type Interval = [number, number];

function validate(iv: readonly [number, number]): void {
  const [s, e] = iv;
  if (!Number.isFinite(s) || !Number.isFinite(e) || s > e) {
    throw new RangeError(`invalid interval [${s}, ${e}]`);
  }
}

// ---- L1 ----

/** Sort by start, then sweep: extend the last output interval or start a new one. */
export function mergeIntervals(intervals: ReadonlyArray<readonly [number, number]>): Interval[] {
  for (const iv of intervals) validate(iv);
  const sorted = intervals.map((iv): Interval => [iv[0], iv[1]]).sort((a, b) => a[0] - b[0]);
  const out: Interval[] = [];
  for (const iv of sorted) {
    const last = out[out.length - 1];
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]); // touching counts as overlap
    else out.push(iv);
  }
  return out;
}

// ---- L2 ----

/** `merged` must be sorted and non-overlapping. One linear pass, no re-sort. */
export function insertInterval(
  merged: ReadonlyArray<readonly [number, number]>,
  add: readonly [number, number],
): Interval[] {
  validate(add);
  const out: Interval[] = [];
  let [s, e] = add;
  let i = 0;
  while (i < merged.length && merged[i]![1] < s) {
    out.push([merged[i]![0], merged[i]![1]]);
    i++;
  }
  while (i < merged.length && merged[i]![0] <= e) {
    s = Math.min(s, merged[i]![0]);
    e = Math.max(e, merged[i]![1]);
    i++;
  }
  out.push([s, e]);
  for (; i < merged.length; i++) out.push([merged[i]![0], merged[i]![1]]);
  return out;
}

/** Free slots inside `window` not covered by any busy interval. */
export function findGaps(
  busy: ReadonlyArray<readonly [number, number]>,
  window: readonly [number, number],
  minLength = 0,
): Interval[] {
  validate(window);
  if (minLength < 0) throw new RangeError('minLength must be >= 0');
  const [ws, we] = window;
  const gaps: Interval[] = [];
  let cursor = ws;
  for (const [s, e] of mergeIntervals(busy)) {
    if (e <= ws) continue;
    if (s >= we) break;
    if (s > cursor) gaps.push([cursor, s]);
    cursor = Math.max(cursor, e);
  }
  if (cursor < we) gaps.push([cursor, we]);
  return gaps.filter(([s, e]) => e - s > 0 && e - s >= minLength);
}

// ---- L3 ----

export interface StoredInterval {
  id: string;
  interval: Interval;
}

interface TNode {
  id: string;
  start: number;
  end: number;
  maxEnd: number; // largest `end` anywhere in this subtree
  pri: number;
  left: TNode | null;
  right: TNode | null;
}

/**
 * Augmented treap (a randomised balanced BST) ordered by (start, id).
 * Each node stores the max end in its subtree, which lets queries skip whole subtrees.
 */
export class IntervalTree {
  private root: TNode | null = null;
  private readonly byId = new Map<string, Interval>();
  private seed = 0x2545f491;

  get size(): number {
    return this.byId.size;
  }

  insert(id: string, interval: readonly [number, number]): void {
    validate(interval);
    if (this.byId.has(id)) throw new Error(`duplicate id: ${id}`);
    this.byId.set(id, [interval[0], interval[1]]);
    const node: TNode = {
      id, start: interval[0], end: interval[1], maxEnd: interval[1],
      pri: this.nextPriority(), left: null, right: null,
    };
    this.root = this.insertNode(this.root, node);
  }

  delete(id: string): boolean {
    const iv = this.byId.get(id);
    if (!iv) return false;
    this.byId.delete(id);
    this.root = this.deleteNode(this.root, iv[0], id);
    return true;
  }

  /** All stored intervals that share at least one point with `query`, sorted by start, then id. */
  overlapping(query: readonly [number, number]): StoredInterval[] {
    validate(query);
    const out: StoredInterval[] = [];
    const [qs, qe] = query;
    const walk = (n: TNode | null): void => {
      if (!n || n.maxEnd < qs) return; // nothing in this subtree reaches the query
      walk(n.left);
      if (n.start > qe) return; // this node and everything to its right start too late
      if (n.end >= qs) out.push({ id: n.id, interval: [n.start, n.end] });
      walk(n.right);
    };
    walk(this.root);
    return out;
  }

  stabbing(point: number): StoredInterval[] {
    return this.overlapping([point, point]);
  }

  // ---- internals ----

  private nextPriority(): number {
    // xorshift32: deterministic, no Math.random
    let x = this.seed;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this.seed = x >>> 0;
    return this.seed;
  }

  private static cmp(start: number, id: string, n: TNode): number {
    if (start !== n.start) return start - n.start;
    return id < n.id ? -1 : id > n.id ? 1 : 0;
  }

  private static update(n: TNode): void {
    n.maxEnd = Math.max(n.end, n.left?.maxEnd ?? -Infinity, n.right?.maxEnd ?? -Infinity);
  }

  private static rotateRight(n: TNode): TNode {
    const l = n.left!;
    n.left = l.right;
    l.right = n;
    IntervalTree.update(n);
    IntervalTree.update(l);
    return l;
  }

  private static rotateLeft(n: TNode): TNode {
    const r = n.right!;
    n.right = r.left;
    r.left = n;
    IntervalTree.update(n);
    IntervalTree.update(r);
    return r;
  }

  private insertNode(n: TNode | null, node: TNode): TNode {
    if (!n) return node;
    if (IntervalTree.cmp(node.start, node.id, n) < 0) {
      n.left = this.insertNode(n.left, node);
      if (n.left.pri > n.pri) n = IntervalTree.rotateRight(n);
    } else {
      n.right = this.insertNode(n.right, node);
      if (n.right.pri > n.pri) n = IntervalTree.rotateLeft(n);
    }
    IntervalTree.update(n);
    return n;
  }

  private deleteNode(n: TNode | null, start: number, id: string): TNode | null {
    if (!n) return null;
    const c = IntervalTree.cmp(start, id, n);
    if (c < 0) n.left = this.deleteNode(n.left, start, id);
    else if (c > 0) n.right = this.deleteNode(n.right, start, id);
    else {
      if (!n.left) return n.right;
      if (!n.right) return n.left;
      // Rotate the higher-priority child up, then keep deleting below.
      if (n.left.pri > n.right.pri) {
        n = IntervalTree.rotateRight(n);
        n.right = this.deleteNode(n.right, start, id);
      } else {
        n = IntervalTree.rotateLeft(n);
        n.left = this.deleteNode(n.left, start, id);
      }
    }
    IntervalTree.update(n);
    return n;
  }
}
