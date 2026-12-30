// Reference solution for 077 · Merge Intervals.

export type Interval = [number, number];

export function merge(intervals: Interval[]): Interval[] {
  for (const [s, e] of intervals) {
    if (s > e) throw new RangeError(`invalid interval [${s}, ${e}]`);
  }
  // Sort a copy by start; the caller's array stays as it was.
  const sorted = [...intervals].sort((x, y) => x[0] - y[0]);
  const out: Interval[] = [];
  for (const [s, e] of sorted) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) {
      // Overlaps or touches the current block: extend it (it may be fully contained).
      if (e > last[1]) last[1] = e;
    } else {
      out.push([s, e]); // a new array, never the caller's tuple
    }
  }
  return out;
}

export function intervalIntersection(a: Interval[], b: Interval[]): Interval[] {
  const out: Interval[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const [as, ae] = a[i]!;
    const [bs, be] = b[j]!;
    const lo = Math.max(as, bs);
    const hi = Math.min(ae, be);
    if (lo <= hi) out.push([lo, hi]);
    // The interval that ends first can't meet anything later in the other list.
    if (ae < be) i++;
    else j++;
  }
  return out;
}
