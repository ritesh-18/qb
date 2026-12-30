// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// Given
export type Point = [number, number];

// L1 and L2 (L2 = the same function, but O(n log k))
export function kClosest(points: Point[], k: number): Point[] {
  throw new Error('TODO');
}

// L3
export class KClosestTracker {
  constructor(k: number, origin: Point = [0, 0]) {
    throw new Error('TODO: implement KClosestTracker');
  }

  add(p: Point): void {
    throw new Error('TODO');
  }

  closest(): Point[] {
    throw new Error('TODO');
  }
}
