# 076 · Find Median from Data Stream

**Topic:** two heaps · **Asked at:** Google, Amazon, Meta, Microsoft, Uber (live latency medians, trading dashboards)

Numbers arrive one at a time. At any moment you must be able to report the median of everything seen so far. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 076                  # your code
npm run test:solution -- 076     # the reference solution
```

The **median** is the middle value once the numbers are sorted. With an even count, it is the average of the two middle values: the median of `[1, 2, 3, 4]` is `2.5`.

---

## L1 · A running median

```ts
const m = new MedianFinder();
m.addNum(1);
m.addNum(2);
m.findMedian(); // 1.5
m.addNum(3);
m.findMedian(); // 2
```

- `new MedianFinder()`.
- `addNum(num: number): void` adds a number. Numbers are integers with absolute value at most 10⁹, and can repeat.
- `findMedian(): number` returns the median of all numbers added so far. If nothing has been added, it throws a `RangeError`.
- `size` (a getter) returns how many numbers have been added.

## L2 · O(log n) add, O(1) median

- `addNum` must be **O(log n)** and `findMedian` **O(1)**.
- The tests add 200,000 numbers and ask for the median after every one, with a 1.5 s limit. Sorting on each call, or inserting into a sorted array, is too slow.
- Hint: keep the smaller half and the larger half of the numbers in two separate heaps.

## L3 · Sliding window median

Now only the last `k` numbers count (for example, "median response time over the last 1,000 requests").

```ts
medianSlidingWindow([1, 3, -1, -3, 5, 3, 6, 7], 3);
// [1, -1, -1, 3, 5, 6]
// windows: [1 3 -1] [3 -1 -3] [-1 -3 5] [-3 5 3] [5 3 6] [3 6 7]
```

- `medianSlidingWindow(nums: number[], k: number): number[]` returns the median of every window of `k` consecutive numbers, from left to right. The result has `nums.length - k + 1` entries.
- `k` must be an integer with `1 <= k <= nums.length`, or the function throws a `RangeError`.
- The tests use 100,000 numbers with `k = 50,000` and a 1.5 s limit, so re-sorting each window, or keeping the window in a sorted array, is too slow. Aim for **O(n log n)**.
- Hint: the two heaps from L2 can't delete from the middle. Instead, remember which values *should* be deleted and drop them when they reach the top of a heap.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
