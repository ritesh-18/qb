// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// L1 and L2 (L2 = the same class, but add() must be O(log k))
export class KthLargest {
  constructor(k: number, nums: number[] = []) {
    throw new Error('TODO: implement KthLargest');
  }

  add(val: number): number | undefined {
    throw new Error('TODO');
  }
}

// L3
export class KthLargestWithRemove {
  constructor(k: number, nums: number[] = []) {
    throw new Error('TODO: implement KthLargestWithRemove');
  }

  get size(): number {
    throw new Error('TODO');
  }

  add(val: number): void {
    throw new Error('TODO');
  }

  remove(val: number): boolean {
    throw new Error('TODO');
  }

  kth(): number | undefined {
    throw new Error('TODO');
  }
}
