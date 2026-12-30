// Reference solution for 080 · Meeting Rooms II.

export type Interval = [number, number];

function check(intervals: Interval[]): void {
  for (const [s, e] of intervals) {
    if (!(s < e)) throw new RangeError(`invalid meeting [${s}, ${e}]: need start < end`);
  }
}

export function canAttendMeetings(intervals: Interval[]): boolean {
  check(intervals);
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i]![0] < sorted[i - 1]![1]) return false;
  }
  return true;
}

// Sweep over sorted starts and sorted ends. Each start needs a room; every end
// at or before that start has already handed its room back.
export function minMeetingRooms(intervals: Interval[]): number {
  check(intervals);
  const starts = Float64Array.from(intervals, (x) => x[0]).sort();
  const ends = Float64Array.from(intervals, (x) => x[1]).sort();
  let inUse = 0;
  let maxInUse = 0;
  let j = 0;
  for (let i = 0; i < starts.length; i++) {
    while (ends[j]! <= starts[i]!) {
      j++;
      inUse--;
    }
    inUse++;
    if (inUse > maxInUse) maxInUse = inUse;
  }
  return maxInUse;
}

// A tiny binary min-heap with a custom comparison.
class Heap<T> {
  private readonly a: T[] = [];

  constructor(private readonly before: (x: T, y: T) => boolean) {}

  get size(): number {
    return this.a.length;
  }

  peek(): T | undefined {
    return this.a[0];
  }

  push(x: T): void {
    const a = this.a;
    a.push(x);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.before(x, a[p]!)) break;
      a[i] = a[p]!;
      i = p;
    }
    a[i] = x;
  }

  pop(): T {
    const a = this.a;
    const top = a[0]!;
    const last = a.pop()!;
    const n = a.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const r = l + 1;
        const c = r < n && this.before(a[r]!, a[l]!) ? r : l;
        if (!this.before(a[c]!, last)) break;
        a[i] = a[c]!;
        i = c;
      }
      a[i] = last;
    }
    return top;
  }
}

// L3: one heap of busy rooms ordered by end time, one heap of free room numbers.
export function assignRooms(intervals: Interval[]): number[] {
  check(intervals);
  const order = intervals
    .map((_, i) => i)
    .sort((a, b) => intervals[a]![0] - intervals[b]![0] || a - b);
  const busy = new Heap<{ end: number; room: number }>((x, y) => x.end < y.end);
  const free = new Heap<number>((x, y) => x < y);
  const room = new Array<number>(intervals.length);
  let opened = 0;
  for (const i of order) {
    const [s, e] = intervals[i]!;
    while (busy.size > 0 && busy.peek()!.end <= s) free.push(busy.pop().room);
    const r = free.size > 0 ? free.pop() : opened++;
    room[i] = r;
    busy.push({ end: e, room: r });
  }
  return room;
}
