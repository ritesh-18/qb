// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// Given
export type Interval = [number, number];

// L1
export function insert(intervals: Interval[], newInterval: Interval): Interval[] {
  throw new Error('TODO');
}

// L2
export function insertMany(intervals: Interval[], newIntervals: Interval[]): Interval[] {
  throw new Error('TODO');
}

// L3 (half-open ranges [left, right))
export class RangeModule {
  constructor() {
    throw new Error('TODO: implement RangeModule');
  }

  addRange(left: number, right: number): void {
    throw new Error('TODO');
  }

  removeRange(left: number, right: number): void {
    throw new Error('TODO');
  }

  queryRange(left: number, right: number): boolean {
    throw new Error('TODO');
  }

  ranges(): Interval[] {
    throw new Error('TODO');
  }
}
