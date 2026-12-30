# 022 · Min Stack

**Pattern:** stack (design) · **Asked at:** Amazon, Bloomberg, Microsoft, Goldman Sachs

Design a stack that can also tell you its smallest element at any moment, with every operation in constant time. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 022                  # your code
npm run test:solution -- 022     # the reference solution
```

---

## L1 · The stack

```ts
export class MinStack {
  push(x: number): void;
  pop(): number;        // removes and returns the top value
  top(): number;        // returns the top value without removing it
  getMin(): number;     // smallest value currently in the stack
  get size(): number;
}
```

- `pop`, `top` and `getMin` on an empty stack throw a `RangeError`.
- Values are any finite numbers, including negatives and duplicates.

```ts
const s = new MinStack();
s.push(-2); s.push(0); s.push(-3);
s.getMin(); // -3
s.pop();    // -3
s.top();    // 0
s.getMin(); // -2  (the old minimum comes back)
```

## L2 · O(1) for every operation

- `push`, `pop`, `top`, `getMin` and `size` must all be **O(1)**. Scanning the stack in `getMin` is O(n), and the tests run 300,000 operations with `getMin` after each one, which a scan can't finish in time.
- Duplicates of the minimum must work: push `1`, push `1`, pop, and the minimum is still `1`.
- Very large and very small values (up to `Number.MAX_SAFE_INTEGER` in size) must work. Don't use tricks that overflow.

## L3 · A queue with getMin

```ts
export class MinQueue {
  enqueue(x: number): void;
  dequeue(): number;    // removes and returns the oldest value
  front(): number;      // the oldest value, not removed
  getMin(): number;     // smallest value currently in the queue
  get size(): number;
}
```

- First in, first out. `dequeue`, `front` and `getMin` on an empty queue throw a `RangeError`.
- Every operation must be **amortised O(1)**: a single call may be slow now and then, but any sequence of m calls takes O(m) total.
- Hint: build it from two of your L1 stacks.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
