// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// Given (finished code, used by L3): a FIFO queue. Use only these four members inside MyStack.
export class SimpleQueue<T> {
  private items: T[] = [];
  private head = 0;

  enqueue(x: T): void {
    this.items.push(x);
  }

  dequeue(): T {
    if (this.head >= this.items.length) throw new RangeError('dequeue from empty queue');
    const x = this.items[this.head++]!;
    // Drop the consumed prefix now and then, so memory doesn't grow for ever.
    if (this.head > 1024 && this.head * 2 > this.items.length) {
      this.items = this.items.slice(this.head);
      this.head = 0;
    }
    return x;
  }

  front(): T {
    if (this.head >= this.items.length) throw new RangeError('front of empty queue');
    return this.items[this.head]!;
  }

  get size(): number {
    return this.items.length - this.head;
  }
}

// L1 and L2: a FIFO queue built from two stacks (plain arrays used only with push, pop,
// reading the last element, and length). pop and peek throw RangeError when empty.
export class MyQueue<T> {
  push(x: T): void {
    throw new Error('TODO');
  }

  pop(): T {
    throw new Error('TODO');
  }

  peek(): T {
    throw new Error('TODO');
  }

  empty(): boolean {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }
}

// L3: a LIFO stack built from SimpleQueue. pop and top throw RangeError when empty.
export class MyStack<T> {
  push(x: T): void {
    throw new Error('TODO');
  }

  pop(): T {
    throw new Error('TODO');
  }

  top(): T {
    throw new Error('TODO');
  }

  empty(): boolean {
    throw new Error('TODO');
  }

  get size(): number {
    throw new Error('TODO');
  }
}
