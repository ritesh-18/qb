// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

/** A closed interval [start, end] with start <= end. */
export type Interval = [number, number];

export function mergeIntervals(intervals: ReadonlyArray<readonly [number, number]>): Interval[] {
  throw new Error('TODO');
}

// L2
export function insertInterval(
  merged: ReadonlyArray<readonly [number, number]>,
  add: readonly [number, number],
): Interval[] {
  throw new Error('TODO');
}

export function findGaps(
  busy: ReadonlyArray<readonly [number, number]>,
  window: readonly [number, number],
  minLength = 0,
): Interval[] {
  throw new Error('TODO');
}

// L3
export interface StoredInterval {
  id: string;
  interval: Interval;
}

export class IntervalTree {
  constructor() {
    throw new Error('TODO: implement IntervalTree');
  }

  get size(): number {
    throw new Error('TODO');
  }

  insert(id: string, interval: readonly [number, number]): void {
    throw new Error('TODO');
  }

  delete(id: string): boolean {
    throw new Error('TODO');
  }

  overlapping(query: readonly [number, number]): StoredInterval[] {
    throw new Error('TODO');
  }

  stabbing(point: number): StoredInterval[] {
    throw new Error('TODO');
  }
}
