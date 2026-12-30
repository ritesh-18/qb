# 022 · Min Stack: Solution and analysis

## Why interviewers ask this

- **It tests whether you can trade memory for time on purpose.** The obvious `getMin` scans the stack. The fix is to remember extra information at push time so that reads are free. That idea appears in caches, prefix sums and database indexes.
- **It's a small design question.** You write a class, think about empty states, choose an error type, and keep two structures in sync. That's what day-to-day backend code looks like.
- **The follow-up is where SDE-2 candidates stand out.** "Now do it for a queue" leads to the two-stack queue, which is the same trick used for sliding-window minimums and maximums in monitoring systems (for example, the lowest latency in the last 1,000 requests).

**At SDE-2 level, they expect you to:** write L1 with O(1) operations without hints, handle duplicates of the minimum correctly, and derive the MinQueue from two MinStacks when asked.

## The key idea

Store, next to each value, the minimum of everything at or below it. Then the minimum is always at the top.

```
 push 5   values: [5]          mins: [5]
 push 3   values: [5,3]        mins: [5,3]
 push 7   values: [5,3,7]      mins: [5,3,3]
 push 1   values: [5,3,7,1]    mins: [5,3,3,1]
 pop      values: [5,3,7]      mins: [5,3,3]    → getMin() = 3
```

A stack only changes at the top, so the minimum of the part below never changes while you're above it. That's why a snapshot per level is always correct.

## How to recognise this pattern

- "Support an extra query (`min`, `max`, `sum`) on a stack **in O(1)**".
- The structure only changes at one end, so history can be stored alongside each element.
- Related problems: Max Stack (LeetCode 716), Sliding Window Maximum (239, see the MinQueue below), Online Stock Span (901), and "undo" stacks in editors that store a snapshot per operation.

## Approaches

**1. Brute force: scan on `getMin`.** `push` and `pop` are O(1), `getMin` is O(n).

```
getMin(): return min(values)
```

**2. Better: a parallel min-stack with every level.** All operations O(1). Space 2n. This is the reference solution.

```
push(x): values.push(x); mins.push(min(x, mins.top or x))
pop():   mins.pop(); return values.pop()
getMin(): return mins.top
```

**3. Space-saving variant: push to `mins` only when `x <= current min`.** Still O(1). On `pop`, pop from `mins` only if the popped value equals `mins.top`. The `<=` matters: with `<`, pushing `1, 1` and popping once would lose the minimum. It saves memory when the minimum rarely changes, but it's the version with the classic bug, so mention the duplicate case.

There is also an "encoded difference" trick that stores `x - min` in a single stack. It uses O(1) extra space, but in languages with fixed-size integers it overflows. Mention it, but don't lead with it.

**How to talk through it:** "Scanning makes `getMin` linear. A stack only changes at the top, so I can save the minimum at each height when I push. Then `getMin` just reads the top."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | push, pop, top, getMin, errors | Two arrays kept the same length. `RangeError` for empty. |
| L2 | O(1) proven by a 300k test, duplicates, extremes | Store the min per level, so duplicates can't break anything. No arithmetic tricks, so nothing overflows. |
| L3 | MinQueue | Two MinStacks. Push to `back`. When `front` is empty, pour `back` into it. The min is the smaller of the two stack mins. |

### Why two stacks make a queue

Pouring a stack into another reverses it, so the oldest item ends up on top of `front`. Each element is moved at most once from `back` to `front`, so the total work over m operations is O(m). That's what amortised O(1) means. Because each stack tracks its own minimum, the queue's minimum is `min(back.getMin(), front.getMin())`.

```
 enqueue 1,5,3    back: [1,5,3]   front: []
 dequeue          pour → front: [3,5,1]  pop 1
 enqueue 0        back: [0]       front: [3,5]
 getMin           min(0, 3) = 0
```

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
push(x: number): void {
  const m = this.mins.length === 0 ? x : Math.min(x, this.mins[this.mins.length - 1]!);
  this.values.push(x);
  this.mins.push(m);
}

// MinQueue
private refill(): void {
  if (this.frontStack.size === 0) {
    while (this.back.size > 0) this.frontStack.push(this.back.pop());
  }
}

getMin(): number {
  if (this.size === 0) throw new RangeError('getMin of empty queue');
  if (this.back.size === 0) return this.frontStack.getMin();
  if (this.frontStack.size === 0) return this.back.getMin();
  return Math.min(this.back.getMin(), this.frontStack.getMin());
}
```

## Complexity

| Operation | Time | Space |
| --- | --- | --- |
| MinStack: all operations | O(1) | O(n) total, 2 numbers per element |
| MinQueue: `enqueue`, `getMin`, `size` | O(1) | O(n) |
| MinQueue: `dequeue`, `front` | amortised O(1), worst case O(n) for one call | |

## Common mistakes

1. **Storing a single `min` variable.** After you pop the minimum, you don't know what the previous one was.
2. **Using `<` instead of `<=` in the space-saving version**, which loses the minimum when it's pushed twice.
3. **Recomputing the min with `Math.min(...values)`** on pop. It's O(n) and, with large arrays, the spread can overflow the call stack.
4. **Returning `undefined` or `Infinity` on an empty stack** instead of a clear error. Callers then compute with garbage.
5. **In MinQueue, pouring `back` into `front` on every dequeue** even when `front` isn't empty. That breaks FIFO order.
6. **Taking only `front.getMin()` in MinQueue**, forgetting the items still sitting in `back`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| push, top, getMin, pop | The basic contract from the README example. |
| previous minimum comes back | Catches mistake 1. |
| single element, empty errors | Boundaries and the `RangeError` contract (mistake 4). |
| duplicate minimum | Catches mistake 2. |
| `MAX_SAFE_INTEGER` values | Rules out tricks that overflow or lose precision. |
| 5,000 random operations vs an array | A brute-force reference checks every step. |
| 300,000 operations with getMin | A scanning `getMin` is O(n²) here and times out. |
| MinQueue FIFO and min changes | Mistakes 5 and 6. |
| MinQueue random vs array | Full behaviour against a simple reference. |
| sliding-window minimum, 200k values | The real use of MinQueue, and an amortised-time check. |

## How to test

```bash
cd practice/dsa
npm test -- 022
npx vitest 022                  # watch mode
npx vitest run 022 -t "L2"      # one level
npm run test:solution -- 022
```

## Follow-up questions to expect

- **"Support `popMin()` too."** Now you need to remove from the middle. Use a doubly linked list for stack order plus a sorted structure (a balanced tree, or a heap with lazy deletion) for value order. `popMin` becomes O(log n). This is LeetCode 716, Max Stack.
- **"Do it with O(1) extra space."** Store `x - min` instead of `x`. When the stored difference is negative, the real value was the new minimum, and the old minimum is `min - diff`. It works with arbitrary precision numbers, but in Java or C++ the subtraction can overflow, so use 64-bit integers.
- **"Sliding window maximum over a stream of metrics."** Either the two-stack MinQueue (with max instead of min) or a monotonic deque (question 024's pattern). Both are amortised O(1) per item. The deque uses less memory because it drops values that can never be the answer.
- **"Make it thread-safe."** In Node, one thread means no races in a single process. In Java or Go, guard both arrays with one lock so they never drift apart. A lock-free design is hard because two arrays must change together.
- **"Why `RangeError`?"** It signals that the call was invalid for the current state. Some teams prefer returning `undefined` for speed, but then every caller must check. Agree on one convention and document it.
