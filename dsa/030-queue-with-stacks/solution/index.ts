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

export class MyQueue<T> {
  private inbox: T[] = []; // new items go here
  private outbox: T[] = []; // oldest item on top

  push(x: T): void {
    this.inbox.push(x);
  }

  // Move items only when the outbox is empty. Each item moves at most once.
  private shift(): void {
    if (this.outbox.length === 0) {
      while (this.inbox.length > 0) this.outbox.push(this.inbox.pop()!);
    }
  }

  pop(): T {
    if (this.empty()) throw new RangeError('pop from empty queue');
    this.shift();
    return this.outbox.pop()!;
  }

  peek(): T {
    if (this.empty()) throw new RangeError('peek of empty queue');
    this.shift();
    return this.outbox[this.outbox.length - 1]!;
  }

  empty(): boolean {
    return this.inbox.length === 0 && this.outbox.length === 0;
  }

  get size(): number {
    return this.inbox.length + this.outbox.length;
  }
}

export class MyStack<T> {
  private q = new SimpleQueue<T>();

  // Rotate after each push so the newest item is at the front. push is O(n), the rest O(1).
  push(x: T): void {
    this.q.enqueue(x);
    for (let i = 1; i < this.q.size; i++) this.q.enqueue(this.q.dequeue());
  }

  pop(): T {
    if (this.q.size === 0) throw new RangeError('pop from empty stack');
    return this.q.dequeue();
  }

  top(): T {
    if (this.q.size === 0) throw new RangeError('top of empty stack');
    return this.q.front();
  }

  empty(): boolean {
    return this.q.size === 0;
  }

  get size(): number {
    return this.q.size;
  }
}
