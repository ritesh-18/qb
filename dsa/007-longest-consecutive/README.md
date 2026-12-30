# 007 · Longest Consecutive Sequence

**Pattern:** arrays & hashing (set lookups) · **Asked at:** Google, Amazon, Meta, Uber, Flipkart

Given an unsorted array of integers, find the length of the longest run of consecutive values (like 4, 5, 6, 7). The values don't need to be next to each other in the array. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 007                  # your code
npm run test:solution -- 007     # the reference solution
```

---

## L1 · Length of the longest run

```ts
longestConsecutive([100, 4, 200, 1, 3, 2]);          // 4   (1, 2, 3, 4)
longestConsecutive([0, 3, 7, 2, 5, 8, 4, 6, 0, 1]);  // 9   (0 to 8)
longestConsecutive([1, 2, 0, 1]);                    // 3   (duplicates don't break or extend a run)
longestConsecutive([]);                              // 0
```

```ts
export function longestConsecutive(nums: number[]): number;
```

- A run is a set of values `x, x+1, ..., x+L-1` that are all present in the array. Its length is `L`.
- Duplicates count once.
- Values are integers in `[-10^9, 10^9]`. An empty array gives `0`.

## L2 · O(n)

- It must handle `n = 200,000` in well under 1.5 seconds, **including** inputs with many duplicates, such as 100,000 different values plus 100,000 copies of the value that starts the longest run.
- Sorting gives O(n log n). The intended solution is O(n) with a hash set. See SOLUTION.md for the trap with duplicates.

## L3 · Return the run, and handle a stream

**Return the run itself.** Return the values of the longest run in increasing order. If several runs have the same maximum length, return the one with the **smallest** starting value. An empty array gives `[]`.

```ts
export function longestConsecutiveRun(nums: number[]): number[];

longestConsecutiveRun([100, 4, 200, 1, 3, 2]);   // [1, 2, 3, 4]
longestConsecutiveRun([10, 11, 1, 2]);           // [1, 2]   tie: smaller start wins
```

**Streaming.** Numbers arrive one at a time. After each one, you must be able to report the longest run so far, without rescanning everything.

```ts
export class ConsecutiveTracker {
  add(x: number): void;
  longest(): number;
}

const t = new ConsecutiveTracker();
t.add(5); t.add(7);   t.longest();   // 1
t.add(6);             t.longest();   // 3   (6 joins the runs [5] and [7])
t.add(6);             t.longest();   // 3   (duplicates are ignored)
```

- `add` must be close to O(1) on average. Adding 200,000 numbers must finish in well under 1.5 seconds.
- A new tracker's `longest()` is `0`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
