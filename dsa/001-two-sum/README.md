# 001 · Two Sum

**Pattern:** arrays & hashing · **Asked at:** almost every phone screen (Amazon, Google, Microsoft, Flipkart, Swiggy)

You get an array of numbers and a target. Find two different positions whose values add up to the target. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 001                  # your code
npm run test:solution -- 001     # the reference solution
```

---

## L1 · Find one pair

```ts
twoSum([2, 7, 11, 15], 9);   // [0, 1]   because 2 + 7 = 9
twoSum([3, 2, 4], 6);        // [1, 2]   because 2 + 4 = 6 (index 0 can't be used twice)
twoSum([3, 3], 6);           // [0, 1]
twoSum([1, 2, 3], 100);      // null
```

```ts
export function twoSum(nums: number[], target: number): [number, number] | null;
```

- Return `[i, j]` with `i < j` and `nums[i] + nums[j] === target`.
- You may not use the same index twice. The same **value** at two different indices is fine.
- If several pairs work, return any one of them. The tests check that your pair is valid.
- If no pair exists (including an empty array or a single element), return `null`.
- Values are integers and can be negative or zero. `|nums[i]|` and `|target|` are at most `10^9`.

## L2 · Make it O(n), and the sorted version in O(1) space

- `twoSum` must handle `n = 100,000` in well under 1.5 seconds. The O(n²) "try every pair" approach does about 5 billion checks and will time out.
- Add `twoSumSorted`. The input is already sorted in ascending order (it may contain duplicates and negatives). Use **O(1) extra space**: no map, no set, no copy of the array.

```ts
export function twoSumSorted(sorted: number[], target: number): [number, number] | null;

twoSumSorted([-3, 1, 1, 4, 9], 2);   // [1, 2]   because 1 + 1 = 2
```

Same return rules as L1: `i < j`, any valid pair, `null` if none.

## L3 · All pairs, and a data structure that keeps receiving numbers

**All unique value pairs.** Return every distinct pair of **values** `[a, b]` that adds up to the target, where `a <= b`. Each pair appears once, however many times its values repeat. `[a, a]` is only allowed if `a` appears at least twice. Sort the result by `a` ascending.

```ts
export function twoSumAllPairs(nums: number[], target: number): [number, number][];

twoSumAllPairs([1, 5, 3, 3, 5, 1, 4], 6);   // [[1, 5], [3, 3]]
twoSumAllPairs([3], 6);                     // []
```

**Streaming.** Numbers arrive one at a time and you must answer "does any pair of numbers added so far sum to `t`?" at any moment.

```ts
export class TwoSumStream {
  add(n: number): void;
  find(target: number): boolean;
}

const s = new TwoSumStream();
s.add(1); s.add(3); s.add(5);
s.find(4);   // true  (1 + 3)
s.find(7);   // false
s.find(10);  // false (5 was only added once)
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
