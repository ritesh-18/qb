// Reference solution for 073 · K Closest Points to Origin.

export type Point = [number, number];

interface Entry {
  point: Point;
  dist: number; // squared distance
  order: number; // index or arrival number, for tie-breaking
}

// "a ranks after b" in the answer: farther away, or same distance and later.
const after = (a: Entry, b: Entry) => a.dist > b.dist || (a.dist === b.dist && a.order > b.order);

// Max-heap by `after`: the top is the worst of the kept entries.
class WorstFirstHeap {
  readonly a: Entry[] = [];

  get size(): number {
    return this.a.length;
  }

  peek(): Entry | undefined {
    return this.a[0];
  }

  push(e: Entry): void {
    const a = this.a;
    a.push(e);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!after(e, a[p]!)) break;
      a[i] = a[p]!;
      i = p;
    }
    a[i] = e;
  }

  replaceTop(e: Entry): void {
    const a = this.a;
    const n = a.length;
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      if (l >= n) break;
      const r = l + 1;
      const c = r < n && after(a[r]!, a[l]!) ? r : l;
      if (!after(a[c]!, e)) break;
      a[i] = a[c]!;
      i = c;
    }
    a[i] = e;
  }

  // Offer an entry to a heap that keeps at most k entries.
  offer(e: Entry, k: number): void {
    if (k === 0) return;
    if (this.size < k) this.push(e);
    else if (after(this.peek()!, e)) this.replaceTop(e);
  }

  sortedPoints(): Point[] {
    return [...this.a].sort((x, y) => (after(x, y) ? 1 : after(y, x) ? -1 : 0)).map((e) => e.point);
  }
}

function checkK(k: number, max: number): void {
  if (!Number.isInteger(k) || k < 0 || k > max) throw new RangeError(`k must be an integer from 0 to ${max}`);
}

export function kClosest(points: Point[], k: number): Point[] {
  checkK(k, points.length);
  const heap = new WorstFirstHeap();
  points.forEach((p, i) => heap.offer({ point: p, dist: p[0] * p[0] + p[1] * p[1], order: i }, k));
  return heap.sortedPoints();
}

export class KClosestTracker {
  private readonly heap = new WorstFirstHeap();
  private arrivals = 0;

  constructor(private readonly k: number, private readonly origin: Point = [0, 0]) {
    checkK(k, Infinity);
  }

  add(p: Point): void {
    const dx = p[0] - this.origin[0];
    const dy = p[1] - this.origin[1];
    this.heap.offer({ point: p, dist: dx * dx + dy * dy, order: this.arrivals++ }, this.k);
  }

  closest(): Point[] {
    return this.heap.sortedPoints();
  }
}
