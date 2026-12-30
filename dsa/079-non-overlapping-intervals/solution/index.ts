// Reference solution for 079 · Non-overlapping Intervals.

export type Interval = [number, number];

function checkHalfOpen(intervals: Interval[]): void {
  for (const [s, e] of intervals) {
    if (!(s < e)) throw new RangeError(`invalid interval [${s}, ${e}]: need start < end`);
  }
}

// Greedy by earliest end: the interval that finishes first leaves the most room
// for everything after it. Returns the indexes kept, in the order they were chosen.
function greedyKeep(intervals: Interval[]): number[] {
  const order = intervals.map((_, i) => i).sort((a, b) => intervals[a]![1] - intervals[b]![1]);
  const kept: number[] = [];
  let lastEnd = -Infinity;
  for (const i of order) {
    const [s, e] = intervals[i]!;
    if (s >= lastEnd) {
      // Half-open: starting exactly where the last one ends is fine.
      kept.push(i);
      lastEnd = e;
    }
  }
  return kept;
}

export function eraseOverlapIntervals(intervals: Interval[]): number {
  checkHalfOpen(intervals);
  return intervals.length - greedyKeep(intervals).length;
}

export function maxNonOverlappingSet(intervals: Interval[]): number[] {
  checkHalfOpen(intervals);
  return greedyKeep(intervals).sort((a, b) => a - b);
}

// Same greedy, closed intervals: shoot at the end of the balloon that ends first;
// that arrow bursts every balloon that starts at or before that point.
export function findMinArrowShots(points: Interval[]): number {
  for (const [s, e] of points) {
    if (s > e) throw new RangeError(`invalid balloon [${s}, ${e}]`);
  }
  const sorted = [...points].sort((a, b) => a[1] - b[1]);
  let arrows = 0;
  let arrowAt = -Infinity;
  for (const [s, e] of sorted) {
    if (s > arrowAt) {
      arrows++;
      arrowAt = e;
    }
  }
  return arrows;
}
