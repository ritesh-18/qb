// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// L1 and L2: every method O(1). pop, top and getMin throw RangeError when empty.
export class MinStack {
  push(x: number): void {
    throw new Error('TODO');
  }

  pop(): number {
    throw new Error('TODO');
  }

  top(): number {
    throw new Error('TODO');
  }

  getMin(): number {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }
}

// L3: a FIFO queue with getMin, all operations amortised O(1).
export class MinQueue {
  enqueue(x: number): void {
    throw new Error('TODO');
  }

  dequeue(): number {
    throw new Error('TODO');
  }

  front(): number {
    throw new Error('TODO');
  }

  getMin(): number {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }
}
