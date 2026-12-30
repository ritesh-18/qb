# 030 · Queue Using Stacks

**Pattern:** stack and queue design · **Asked at:** Microsoft, Amazon, Bloomberg, Adobe

Build a first-in, first-out queue using only two stacks, so that every operation is O(1) on average. Then do the reverse: a stack built from a queue. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 030                  # your code
npm run test:solution -- 030     # the reference solution
```

---

## L1 · A queue from two stacks

```ts
export class MyQueue<T> {
  push(x: T): void;     // add to the back
  pop(): T;             // remove and return the front
  peek(): T;            // return the front without removing it
  empty(): boolean;
  get size(): number;
}
```

- Inside `MyQueue`, use **two arrays as stacks only**: `push`, `pop`, reading the last element, and `length`. No `shift`, `unshift`, `splice` or index access other than the last element.
- `pop` and `peek` on an empty queue throw a `RangeError`.
- Values can be anything, including `0` and `null`.

```ts
const q = new MyQueue<number>();
q.push(1); q.push(2);
q.peek();  // 1
q.pop();   // 1
q.empty(); // false
```

## L2 · Amortised O(1)

- Any sequence of `m` operations must take **O(m)** total time. A single `pop` may sometimes take longer, but each element may be moved between your stacks **at most once**.
- The tests push 150,000 items, then alternate `peek`, `pop` and `push` 150,000 times, and also run 1,000,000 mixed operations. "Pour everything into the other stack and back on every call" is O(n) per call and times out.

## L3 · A stack from a queue

```ts
export class SimpleQueue<T> {   // Given: finished code in src/index.ts
  enqueue(x: T): void;
  dequeue(): T;
  front(): T;
  get size(): number;
}

export class MyStack<T> {
  push(x: T): void;
  pop(): T;             // remove and return the most recently pushed value
  top(): T;             // return it without removing it
  empty(): boolean;
  get size(): number;
}
```

- `SimpleQueue` is **given** in the starter. Inside `MyStack`, use one `SimpleQueue` (or two) and only its four members.
- `pop` and `top` on an empty stack throw a `RangeError`.
- You can't make every operation O(1) here. Choose which operation is O(n) and be ready to explain why.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
