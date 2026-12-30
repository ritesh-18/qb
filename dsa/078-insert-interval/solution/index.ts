// Reference solution for 078 · Insert Interval.

export type Interval = [number, number];

function checkClosed([s, e]: Interval): void {
  if (s > e) throw new RangeError(`invalid interval [${s}, ${e}]`);
}

// One pass in three phases: intervals entirely before the new one, the ones that
// overlap or touch it (absorbed), and the ones entirely after it.
export function insert(intervals: Interval[], newInterval: Interval): Interval[] {
  checkClosed(newInterval);
  const out: Interval[] = [];
  let [s, e] = newInterval;
  let i = 0;
  const n = intervals.length;
  while (i < n && intervals[i]![1] < s) {
    const [a, b] = intervals[i++]!;
    out.push([a, b]);
  }
  while (i < n && intervals[i]![0] <= e) {
    s = Math.min(s, intervals[i]![0]);
    e = Math.max(e, intervals[i]![1]);
    i++;
  }
  out.push([s, e]);
  while (i < n) {
    const [a, b] = intervals[i++]!;
    out.push([a, b]);
  }
  return out;
}

// Sort only the new intervals, then walk both sorted lists like the merge step of
// merge sort, extending the last output interval whenever the next one overlaps or touches it.
export function insertMany(intervals: Interval[], newIntervals: Interval[]): Interval[] {
  newIntervals.forEach(checkClosed);
  const extra = [...newIntervals].sort((x, y) => x[0] - y[0]);
  const out: Interval[] = [];
  const take = ([s, e]: Interval) => {
    const last = out[out.length - 1];
    if (last && s <= last[1]) {
      if (e > last[1]) last[1] = e;
    } else {
      out.push([s, e]);
    }
  };
  let i = 0;
  let j = 0;
  while (i < intervals.length || j < extra.length) {
    if (j >= extra.length || (i < intervals.length && intervals[i]![0] <= extra[j]![0])) {
      take(intervals[i++]!);
    } else {
      take(extra[j++]!);
    }
  }
  return out;
}

// L3: a sorted array of disjoint, non-adjacent half-open ranges.
export class RangeModule {
  private list: Interval[] = [];

  private static check(left: number, right: number): void {
    if (!(left < right)) throw new RangeError(`need left < right, got [${left}, ${right})`);
  }

  // Index of the first range whose end is >= x.
  private firstEndingAtOrAfter(x: number): number {
    let lo = 0;
    let hi = this.list.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.list[mid]![1] < x) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  addRange(left: number, right: number): void {
    RangeModule.check(left, right);
    // Ranges that overlap or are adjacent to [left, right) form one block starting at i.
    const i = this.firstEndingAtOrAfter(left);
    let j = i;
    while (j < this.list.length && this.list[j]![0] <= right) {
      left = Math.min(left, this.list[j]![0]);
      right = Math.max(right, this.list[j]![1]);
      j++;
    }
    this.list.splice(i, j - i, [left, right]);
  }

  removeRange(left: number, right: number): void {
    RangeModule.check(left, right);
    // Ranges strictly overlapping [left, right): end > left and start < right.
    let i = this.firstEndingAtOrAfter(left);
    if (i < this.list.length && this.list[i]![1] === left) i++; // only touches: keep it
    let j = i;
    const keep: Interval[] = [];
    while (j < this.list.length && this.list[j]![0] < right) {
      const [s, e] = this.list[j]!;
      if (s < left) keep.push([s, left]); // piece sticking out on the left
      if (e > right) keep.push([right, e]); // piece sticking out on the right
      j++;
    }
    this.list.splice(i, j - i, ...keep);
  }

  queryRange(left: number, right: number): boolean {
    RangeModule.check(left, right);
    // The only range that can contain `left` is the first one ending after it.
    let lo = 0;
    let hi = this.list.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.list[mid]![1] <= left) lo = mid + 1;
      else hi = mid;
    }
    const r = this.list[lo];
    return r !== undefined && r[0] <= left && right <= r[1];
  }

  ranges(): Interval[] {
    return this.list.map(([s, e]) => [s, e]);
  }
}
