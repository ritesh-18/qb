export class MinStack {
  private values: number[] = [];
  // mins[i] is the minimum of values[0..i], so the current min is always on top.
  private mins: number[] = [];

  push(x: number): void {
    const m = this.mins.length === 0 ? x : Math.min(x, this.mins[this.mins.length - 1]!);
    this.values.push(x);
    this.mins.push(m);
  }

  pop(): number {
    if (this.values.length === 0) throw new RangeError('pop from empty stack');
    this.mins.pop();
    return this.values.pop()!;
  }

  top(): number {
    if (this.values.length === 0) throw new RangeError('top of empty stack');
    return this.values[this.values.length - 1]!;
  }

  getMin(): number {
    if (this.mins.length === 0) throw new RangeError('getMin of empty stack');
    return this.mins[this.mins.length - 1]!;
  }

  get size(): number {
    return this.values.length;
  }
}

// Two min-stacks: new items go on `back`; `front` is refilled from `back` (reversed) when empty.
export class MinQueue {
  private back = new MinStack();
  private frontStack = new MinStack();

  enqueue(x: number): void {
    this.back.push(x);
  }

  private refill(): void {
    if (this.frontStack.size === 0) {
      while (this.back.size > 0) this.frontStack.push(this.back.pop());
    }
  }

  dequeue(): number {
    if (this.size === 0) throw new RangeError('dequeue from empty queue');
    this.refill();
    return this.frontStack.pop();
  }

  front(): number {
    if (this.size === 0) throw new RangeError('front of empty queue');
    this.refill();
    return this.frontStack.top();
  }

  getMin(): number {
    if (this.size === 0) throw new RangeError('getMin of empty queue');
    if (this.back.size === 0) return this.frontStack.getMin();
    if (this.frontStack.size === 0) return this.back.getMin();
    return Math.min(this.back.getMin(), this.frontStack.getMin());
  }

  get size(): number {
    return this.back.size + this.frontStack.size;
  }
}
