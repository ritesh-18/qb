# 005 · Top K Frequent Elements

**Pattern:** arrays & hashing (counting, bucket sort, heaps) · **Asked at:** Amazon, Meta, Google, Yelp, Swiggy, PhonePe

Given a list of numbers, return the `k` values that appear most often. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 005                  # your code
npm run test:solution -- 005     # the reference solution
```

---

## L1 · The k most frequent numbers

```ts
topKFrequent([1, 1, 1, 2, 2, 3], 2);   // [1, 2]
topKFrequent([4, 4, 5, 5, 6], 2);      // [4, 5]     4 and 5 tie; smaller value first
topKFrequent([7], 3);                  // [7]        fewer distinct values than k
```

```ts
export function topKFrequent(nums: number[], k: number): number[];
```

- Return up to `k` **distinct** values, ordered by:
  1. how often they appear, highest first, then
  2. the value itself, smallest first, when two values appear equally often.
- If there are fewer than `k` distinct values, return all of them in that order.
- `k` must be a positive integer. Otherwise throw a `RangeError`.
- Values are integers in `[-10^9, 10^9]`. An empty array returns `[]` (for a valid `k`).

## L2 · Faster than sorting everything

- It must handle `n = 200,000` with up to 100,000 distinct values in well under 1.5 seconds. Counting each distinct value by rescanning the array is O(n · distinct) and will time out.
- The usual optimal answers are a **bucket sort by frequency** (frequencies are between 1 and n) or a **min-heap of size k**. Both are explained in SOLUTION.md. Keep the same ordering rules as L1.

## L3 · Words, and a live tracker

**Top k words.** Same idea for strings. Ties are broken alphabetically, using plain JavaScript string comparison (`a < b`), not `localeCompare`.

```ts
export function topKFrequentWords(words: string[], k: number): string[];

topKFrequentWords(['i', 'love', 'code', 'i', 'love', 'tea'], 2);   // ['i', 'love']
topKFrequentWords(['b', 'a', 'c'], 2);                             // ['a', 'b']
```

`k` must be a positive integer, otherwise throw a `RangeError`.

**A live tracker.** Items arrive one at a time (search queries, hashtags, product views). At any moment you can ask for the current top k.

```ts
export class FrequencyTracker {
  add(item: string): void;
  remove(item: string): boolean;
  count(item: string): number;
  top(k: number): string[];
}

const t = new FrequencyTracker();
t.add('cricket'); t.add('ipl'); t.add('cricket');
t.top(1);              // ['cricket']
t.count('ipl');        // 1
t.remove('cricket');   // true  (count goes from 2 to 1)
t.top(2);              // ['cricket', 'ipl']   tie broken alphabetically
```

- `remove(item)` decreases the count by one and returns `true`. If the count was 0, it returns `false`. An item with count 0 never appears in `top`.
- `top(k)` uses the same ordering as `topKFrequentWords`, and throws a `RangeError` if `k` is not a positive integer.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
