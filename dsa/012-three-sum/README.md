# 012 · 3Sum

**Topic:** two pointers, sorting · **Asked at:** Meta, Amazon, Microsoft, Adobe, and most product companies as a medium-level screen

Find every distinct group of three numbers in an array that adds up to zero. The trick is to sort first, so that a two-pointer scan can find pairs in linear time and duplicates sit next to each other. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 012                  # your code
npm run test:solution -- 012     # the reference solution
```

---

## L1 · All unique zero-sum triplets

```ts
export function threeSum(nums: number[]): number[][];
```

- `nums` is an array of integers (possibly negative, possibly with duplicates, possibly empty).
- Return every **distinct** triplet `[a, b, c]` of values taken from three different positions with `a + b + c === 0`.
- Each triplet must be sorted ascending (`a <= b <= c`). Two triplets with the same three values count once.
- The order of the triplets in the result doesn't matter. The tests sort them before comparing.
- **Don't modify `nums`.** Sort a copy if you need to.

```ts
threeSum([-1, 0, 1, 2, -1, -4]); // [[-1, -1, 2], [-1, 0, 1]]
threeSum([0, 1, 1]);             // []
threeSum([0, 0, 0, 0]);          // [[0, 0, 0]]
```

## L2 · O(n²), and the "closest" variant

```ts
export function threeSumClosest(nums: number[], target: number): number;
```

- `threeSum` must run in **O(n²)** time. The tests use 3,000 numbers; the O(n³) triple loop will time out.
- `threeSumClosest(nums, target)` returns the sum of three numbers (from three different positions) that is closest to `target`.
  - If two different sums are equally close (for example `target - 1` and `target + 1`), either is accepted.
  - If `nums` has fewer than 3 elements, throw a `RangeError`.
  - It must also be O(n²).

```ts
threeSumClosest([-1, 2, 1, -4], 1); // 2   (-1 + 2 + 1)
threeSumClosest([0, 0, 0], 1);      // 0
```

## L3 · k-Sum

```ts
export function kSum(nums: number[], k: number, target: number): number[][];
```

- Return every distinct group of `k` values (from `k` different positions) that adds up to `target`. Same output rules as L1: each group sorted ascending, no duplicate groups, any order.
- `k` must be an integer `>= 2`, or throw a `RangeError`. If `k > nums.length`, return `[]`.
- Values and targets fit safely in a JavaScript number (the tests use values up to `1e9` and `k = 4`, so sums reach `4e9`).
- `kSum(nums, 4, target)` is the classic **4Sum**. Aim for O(n^(k−1)) time.

```ts
kSum([1, 0, -1, 0, -2, 2], 4, 0); // [[-2, -1, 1, 2], [-2, 0, 0, 2], [-1, 0, 0, 1]]
kSum([2, 2, 2, 2, 2], 4, 8);      // [[2, 2, 2, 2]]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
