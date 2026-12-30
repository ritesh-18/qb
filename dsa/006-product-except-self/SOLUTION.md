# 006 · Product of Array Except Self: Solution and analysis

## Why interviewers ask this

- **It bans the obvious trick.** "Multiply everything, then divide by `nums[i]`" is O(n), but it fails when there's a zero, and the interviewer forbids division to push you towards **prefix and suffix** thinking.
- **Prefix/suffix is a core pattern.** "Something about everything to my left, combined with something about everything to my right" solves Trapping Rain Water, candy distribution, range queries and this problem.
- **The O(1) extra space follow-up checks discipline.** Most people first write two extra arrays. Folding them into the output array and one running variable shows you understand what you actually need to store.
- **The 2D modulo version checks number handling.** Overflow, a non-prime modulus (so no modular inverse), and flattening a grid are all things that bite in real code.

**At SDE-2 level, they expect you to:** explain why division is fragile (zeros), write the two-array version, then reduce it to O(1) extra space without being pushed, and handle the modular 2D version with correct overflow reasoning.

## The key idea

```
answer[i] = (product of everything left of i) × (product of everything right of i)
```

```
nums           2     3     4     5
left product   1     2     6    24      (left[i] = nums[0] × ... × nums[i-1])
right product 60    20     5     1      (right[i] = nums[i+1] × ... × nums[n-1])
answer        60    40    30    24
```

You don't need both arrays. Write the left products straight into the output, then walk backwards with **one** running variable for the right product and multiply it in.

```
pass 1 (left to right):  out = [1, 2, 6, 24]
pass 2 (right to left):  right = 1  -> out[3] = 24×1
                         right = 5  -> out[2] = 6×5  = 30
                         right = 20 -> out[1] = 2×20 = 40
                         right = 60 -> out[0] = 1×60 = 60
```

## How to recognise this pattern

- "For each position, combine information from everything before it and everything after it."
- "Without division" or "without the inverse operation".
- Range queries on a fixed array ("sum or product from i to j"), which prefix arrays answer in O(1).

Other problems that use it: **Trapping Rain Water** (max to the left and right), **Subarray Sum Equals K (009)** (prefix sums), **Range Sum Query**, **Candy**.

## Approaches

**1. Brute force: O(n²) time.** For each i, multiply every other element.

**2. Division: O(n) time, O(1) space, but fragile.** Total product divided by `nums[i]`. To make it work, count zeros: with two or more zeros everything is 0; with one zero only the zero's position is non-zero (the product of the rest); with none, divide. Also, in integer languages the total can overflow even when every answer fits.

**3. Prefix and suffix arrays: O(n) time, O(n) extra space.**

```
left[0] = 1;  left[i] = left[i-1] × nums[i-1]
right[n-1] = 1;  right[i] = right[i+1] × nums[i+1]
out[i] = left[i] × right[i]
```

**4. Output array plus one variable: O(n) time, O(1) extra space.** Optimal.

**How to talk through it:** "Dividing the total breaks on zeros and is not allowed anyway. Each answer is the product of the left part times the product of the right part, so I'll precompute prefix and suffix products: O(n) time, O(n) space. I can store the prefix products directly in the output and keep the suffix as a single running variable on a second pass, which makes the extra space O(1)."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Correct answers, zeros included, no division | Left product times right product. |
| L2 | 100k values; O(1) extra space | Prefix written into the output, suffix as one variable. |
| L3 | 2D grid, modulo 12345 | Flatten in row-major order and run the same two passes; reduce modulo at every step. |

### Why the 2D version is the 1D version in disguise

"All other cells" doesn't care about rows or columns. Read the grid row by row as one long array (row-major order), and "everything before this cell" plus "everything after this cell" is exactly "all other cells". The two loops just walk the grid forwards and then backwards.

### Why reduce before multiplying

Values go up to 10^9. `10^9 × 10^9 = 10^18`, which is far beyond 2^53 (about 9 × 10^15), the largest integer a JavaScript number holds exactly. Taking `% 12345` first keeps both factors below 12345, so their product is below about 1.5 × 10^8: always exact.

### Why not divide using a modular inverse

A modular inverse of `x` exists only when `x` and the modulus share no factors. 12345 = 3 × 5 × 823, so any value divisible by 3, 5 or 823 has no inverse. The test grids include multiples of 12345 on purpose.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function productExceptSelf(nums: number[]): number[] {
  const n = nums.length;
  const out = new Array<number>(n);
  let left = 1;
  for (let i = 0; i < n; i++) { out[i] = left; left *= nums[i]!; }
  let right = 1;
  for (let i = n - 1; i >= 0; i--) { out[i] = out[i]! * right; right *= nums[i]!; }
  return out;
}

// 2D: same passes over row-major order, reducing at every step
left = (left * (grid[r]![c]! % MOD)) % MOD;
out[r]![c] = (out[r]![c]! * right) % MOD;
```

A small JavaScript detail: `0 × -3` is `-0`. It prints as `0` and `-0 === 0` is `true`, but `Object.is(-0, 0)` is `false`, and some test helpers use `Object.is`. The tests here add `0` to each value (`-0 + 0 === +0`) so either is accepted.

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `productExceptSelf` | O(n) | O(1) besides the output |
| `constructProductMatrix` | O(rows × cols) | O(1) besides the output |

## Common mistakes

1. **Dividing the total product** and getting `NaN` or `Infinity` on zeros (division is banned anyway).
2. **Off-by-one in the prefix**: setting `out[i]` *after* multiplying in `nums[i]`, which includes the element itself.
3. **Allocating left and right arrays** when asked for O(1) extra space.
4. **Mutating the input** to save space. The caller didn't agree to that.
5. **Overflow in the 2D version**: multiplying two raw values up to 10^9 before taking the modulus.
6. **Trying a modular inverse** with a non-prime modulus.
7. **Handling the empty array or single element wrongly.** A single element's answer is 1, the product of nothing.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| basic example | The core behaviour. |
| one zero / two zeros | The cases that break the division approach (mistake 1). |
| empty, single, negatives, all equal | Edge cases (mistake 7). |
| does not modify the input | Mistake 4. |
| random vs brute force | 300 seeded arrays with zeros and negatives. |
| 100k values, ±1 and a single zero | O(n²) would be 10 billion multiplications. |
| large exact products | Values up to 10^12 stay exact. |
| 2D small examples, single cell, single row | The flattening logic. |
| values up to 1e9 | Catches overflow (mistake 5) against a BigInt reference. |
| random grids including multiples of 12345 | 100 seeded grids; zeros modulo 12345 break any inverse trick (mistake 6). |
| 300 × 300 grid | Linear in the number of cells, with spot checks. |

## How to test

```bash
cd practice/dsa
npm test -- 006
npx vitest 006                  # watch mode
npx vitest run 006 -t "L3"      # one level
npm run test:solution -- 006
```

## Follow-up questions to expect

- **"Values can change and you get many queries."** Use a segment tree of products: update in O(log n), and the product of everything except i is `product(0, i-1) × product(i+1, n-1)` in O(log n). Zeros are fine because no division is involved.
- **"Products overflow 64-bit integers."** Work modulo a number (as in L3), use big integers, or work with logarithms (sum of logs) if you only need comparisons or approximate magnitudes. Track the sign and zero count separately with logs.
- **"Do it in one pass."** You can fill from both ends in the same loop: at step i, multiply the running left product into `out[i]` and the running right product into `out[n-1-i]`. It's still O(n); it's a neat trick but harder to read.
- **"Can you parallelise it?"** Prefix products are a **scan**, a standard parallel primitive. Split the array into chunks, compute each chunk's product, scan those, then fix up each chunk. GPUs and MapReduce use this.
