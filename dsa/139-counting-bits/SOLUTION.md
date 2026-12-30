# 139 · Counting Bits: Solution and analysis

## Why interviewers ask this

- **It's the smallest possible "reuse earlier answers" DP.** The popcount of `i` is the popcount of `i >> 1`, plus the last bit. If you see that, L1 is one line and O(n). If you don't, you loop over every bit of every number.
- **It checks that you can think about bits as patterns, not just operators.** L2 asks for a total over a trillion numbers. That only works if you notice each bit position follows a simple repeating pattern.
- **L3 is a classic "count contributions, not pairs" trick.** Comparing every pair is O(n²). Counting per bit how many numbers have it set turns it into O(32 · n). The same move appears in many sum-over-all-pairs problems.
- **Real uses:** popcount is a CPU instruction (`POPCNT`) because it's everywhere: bitmap indexes in databases, Bloom filter fill ratios, Hamming distance for similarity search on binary embeddings (SimHash for near-duplicate web pages), and chess engines counting pieces on bitboards.

**At SDE-2 level, they expect you to:** give the O(n) DP for L1 and explain it, derive the per-bit counting formula for L2 with a small example, and use the "k × (n − k)" contribution trick for L3.

## The key idea

### L1: reuse the answer for `i >> 1`

Shifting `i` right by one drops its last bit. Everything else stays. So:

```text
 popcount(i) = popcount(i >> 1) + (i & 1)

 i = 13 = 1101    i >> 1 = 6 = 110 (2 ones)    i & 1 = 1    → 3
```

Since `i >> 1 < i`, its answer is already in the array. One addition per number.

Another common recurrence is `popcount(i) = popcount(i & (i - 1)) + 1`. `i & (i - 1)` clears the lowest set bit (this is Brian Kernighan's trick), and it's also smaller than `i`.

### L2: every bit is a repeating pattern

Write the numbers `0, 1, 2, …` in binary and look down one column:

```text
 n:     0 1 2 3 4 5 6 7 8 …
 bit 0: 0 1 0 1 0 1 0 1 0     period 2: one 0, one 1
 bit 1: 0 0 1 1 0 0 1 1 0     period 4: two 0s, two 1s
 bit 2: 0 0 0 0 1 1 1 1 0     period 8: four 0s, four 1s
```

Bit `b` repeats a block of `2^b` zeros then `2^b` ones. Among the `count = n + 1` numbers from `0` to `n`:

- full cycles: `floor(count / 2^(b+1))`, each contributing `2^b` ones
- the leftover part: `count mod 2^(b+1)` numbers, of which the ones are `max(0, leftover - 2^b)`

Add that up over the ~40 bit positions. That's O(log n).

Check with `n = 5` (count 6): bit 0 → 3 full cycles × 1 = 3; bit 1 → 1 full cycle × 2 + max(0, 2 − 2) = 2; bit 2 → 0 + max(0, 6 − 4) = 2. Total 7.

### L3: count per bit, not per pair

For one bit position, suppose `k` of the `n` numbers have it set. A pair differs at this bit exactly when one has it and the other doesn't. There are `k × (n − k)` such pairs. Sum over the bits.

```text
 nums = [4, 14, 2]  →  0100, 1110, 0010
 bit 1: set in 14, 2      k=2 → 2 × 1 = 2
 bit 2: set in 4, 14      k=2 → 2 × 1 = 2
 bit 3: set in 14         k=1 → 1 × 2 = 2
 total 6
```

## How to recognise this pattern

- The answer for `i` relates to the answer for a smaller number obtained by a bit operation (`i >> 1`, `i & (i - 1)`).
- A count or sum over a **huge range** of integers, which suggests looking at each bit's pattern instead of each number.
- A sum over **all pairs** of something that splits by bit (XOR, AND, OR, Hamming distance).

Other problems that use the same ideas:

- **Number of 1 Bits**: popcount of a single number, usually with `x & (x - 1)`.
- **Single Number** (question 138): per-bit counting for the "three times" version.
- **Sum of XOR of all pairs**, **Bitwise AND of Numbers Range**: the same per-bit reasoning.

## Approaches

**L1:**

1. **Popcount each number separately, O(n log n).** Loop over its bits, or use `x & (x - 1)` until zero. It works, and it's fine to say first.
2. **DP, O(n).** `ans[i] = ans[i >> 1] + (i & 1)`. Each answer costs one addition.

**L2:**

1. **Sum `countBits(n)`, O(n).** Impossible for `n = 2^40`: it would need terabytes of memory and about a trillion steps.
2. **Per-bit formula, O(log n).** The cycle counting above.
3. **Recursive formula, O(log n).** If `2^k` is the highest power of two `<= n`, then the numbers `0..2^k - 1` contribute `k × 2^(k-1)` ones, the numbers `2^k..n` each contribute one for the top bit (`n - 2^k + 1` of them), and their lower bits repeat `0..n - 2^k`. So `total(n) = k × 2^(k-1) + (n - 2^k + 1) + total(n - 2^k)`.

**L3:**

1. **Every pair, O(n² × bits).** The reference in the tests.
2. **Per-bit counting, O(bits × n).** The `k × (n − k)` trick.

**How to talk through L1:** "I could popcount each number on its own, which is O(log i) each. But `i >> 1` is smaller and I've already computed it, and the only difference is the last bit. So each answer is one lookup plus one bit."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Popcount of every number up to `n` | DP on `i >> 1`. Validate `n`. |
| L2 | The total for `n` up to `2^40`, O(log n) | Count each bit's repeating pattern with arithmetic, not bitwise operators. |
| L3 | Sum of Hamming distances over all pairs | Per bit, `k × (n − k)` pairs differ. 30 bits cover values up to 10⁹. |

### Why arithmetic in L2?

JavaScript's bitwise operators convert numbers to 32-bit integers first. `2 ** 40 >> 1` is `0`, not `2^39`. Above 2^31 you must use `Math.floor(x / 2)`, `x % 2` and powers of two. Doubles represent every integer exactly up to 2^53, and the total for `n = 2^40` is about 2.2 × 10¹³, so plain numbers are safe. (For larger `n`, you'd switch to `BigInt`.) Interviewers like it when you know this limit without being prompted.

### The consistency check in the L2 test

The test checks `totalSetBits(n + 1) - totalSetBits(n) === popcount(n + 1)` for 20,000 random large `n`. That's a property-based test: it doesn't need a brute-force total (which is impossible at this size), but any off-by-one in the cycle formula breaks it.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function countBits(n: number): number[] {
  const ans = new Array<number>(n + 1);
  ans[0] = 0;
  for (let i = 1; i <= n; i++) ans[i] = ans[i >> 1]! + (i & 1);
  return ans;
}

export function totalSetBits(n: number): number {
  const count = n + 1;
  let total = 0;
  for (let half = 1; half <= n; half *= 2) {
    const cycle = half * 2;
    total += Math.floor(count / cycle) * half + Math.max(0, (count % cycle) - half);
  }
  return total;
}

export function totalHammingDistance(nums: number[]): number {
  let total = 0;
  for (let bit = 0; bit < 30; bit++) {
    let ones = 0;
    for (const x of nums) ones += (x >> bit) & 1;
    total += ones * (nums.length - ones);
  }
  return total;
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `countBits` | O(n) | O(n) for the output |
| `totalSetBits` | O(log n) | O(1) |
| `totalHammingDistance` | O(30 · n) | O(1) |
| Per-number popcount (L1 brute force) | O(n log n) | O(n) |
| Every pair (L3 brute force) | O(n² · 30) | O(1) |

## Common mistakes

1. **Using `ans[i - 1]` instead of `ans[i >> 1]`.** The popcount of `i - 1` isn't related to `i` by a fixed amount (`7 → 8` goes from 3 to 1).
2. **Using bitwise operators above 2^31 in L2.** `>>`, `&` and `<<` silently truncate to 32 bits and give wrong answers with no error.
3. **Off-by-one on the range:** `0..n` has `n + 1` numbers. Using `n` instead of `n + 1` as the count breaks the cycle formula.
4. **Forgetting the partial cycle in L2,** or not clamping it with `max(0, …)`.
5. **Counting ordered pairs in L3,** which doubles the answer. `k × (n − k)` already counts each unordered pair once.
6. **Comparing all pairs in L3.** With 100,000 numbers that's about 5 × 10⁹ pairs.
7. **Not validating `n`.** A negative or fractional `n` should be an error, not an empty or strange array.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | Core behaviour. |
| `n = 0` and `n = 1` | Smallest arrays. |
| powers of two and just below | 1023 has ten 1s and 1024 has one: catches mistake 1. |
| invalid `n` | `RangeError` for negative, fractional and too large. |
| every value up to 5,000 vs popcount | An exhaustive brute-force comparison. |
| 2 million answers | Linear time and memory for a big array. |
| L2 small values and 300 random `n` vs brute force | Checks the cycle formula, including partial cycles. |
| L2 closed form for `2^k - 1` | Values around 2^31 and 2^32 catch 32-bit bitwise bugs (mistake 2). |
| L2 out of range | `RangeError` contract. |
| L2 20,000 large queries | O(log n) speed, plus the `total(n+1) − total(n)` property that catches off-by-ones. |
| L3 examples, small and equal inputs | Basic cases and 0. |
| L3 largest values | Top bits near 10⁹. |
| L3 200 random arrays vs every pair | Independent reference. |
| L3 100,000 numbers | Every-pair comparison is far too slow. The 50/50 split has a known exact answer. |

## How to test

```bash
cd practice/dsa
npm test -- 139
npx vitest 139                  # watch mode
npx vitest run 139 -t "L2"      # one level
npm run test:solution -- 139
```

## Follow-up questions to expect

- **"How does the CPU do popcount so fast?"** Modern x86 and ARM chips have a single instruction (`POPCNT` / `CNT`). Without it, a branch-free "SWAR" method adds bits in pairs, then nibbles, then bytes, using masks like `0x55555555` and `0x33333333`, in about 12 operations for 32 bits.
- **"Count set bits in a range [lo, hi]."** `totalSetBits(hi) - totalSetBits(lo - 1)`. The same prefix-sum idea as range sums.
- **"Hamming distance between binary embeddings for search."** Store each embedding as a bit vector, XOR two vectors and popcount the result. It's very fast, which is why binary quantisation is used to make vector search cheaper (some vector databases support it), and why SimHash is used to find near-duplicate web pages.
- **"Sort numbers by their popcount, then by value."** Compute popcounts once (with the DP if the values are small, or with `x & (x - 1)` otherwise), then sort by the pair `(popcount, value)`.
- **"Sum of XOR over all pairs."** Same per-bit trick: bit `b` adds `k × (n − k) × 2^b`. For AND, it's `C(k, 2) × 2^b`, and for OR, it's `(C(n, 2) − C(n − k, 2)) × 2^b`.
