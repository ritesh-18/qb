# 138 · Single Number: Solution and analysis

## Why interviewers ask this

- **It checks whether you know the basic XOR identities,** and whether you can use them to drop a hash map. `x ^ x = 0`, `x ^ 0 = x`, and XOR doesn't care about order. With those three facts, L1 is one line.
- **The follow-ups test real bit reasoning, not a memorised trick.** "Everything else appears three times" breaks XOR. You have to think per bit: count how often each bit is set, modulo 3. "Two numbers appear once" needs a second idea: split the input by a bit where the two answers differ.
- **It shows whether you know your language's integer model.** In JavaScript, bitwise operators work on 32-bit signed integers. Getting `-5` back instead of `4294967291` is a detail interviewers notice.
- **Real uses of the same ideas:** XOR parity for error detection (RAID 5 rebuilds a lost disk by XOR-ing the others), XOR-based checksums, and "find what's missing" checks in data pipelines.

**At SDE-2 level, they expect you to:** write L1 instantly, derive L2 with per-bit counting (the 32-counter version is perfectly fine; the two-mask version is a bonus), and explain the split trick for L3 clearly.

## The key idea

XOR of a value with itself is 0, and XOR with 0 changes nothing. XOR is also commutative and associative, so the order doesn't matter. XOR the whole array, and every pair cancels:

```text
 4 ^ 1 ^ 2 ^ 1 ^ 2
 = 4 ^ (1 ^ 1) ^ (2 ^ 2)
 = 4 ^ 0 ^ 0
 = 4
```

### Thinking per bit (L2)

Look at a single bit position, say bit 0. Every number that appears three times contributes 0 or 3 to the count of 1s there. The single number contributes 0 or 1. So **count mod 3** at each bit is exactly the single number's bit.

```text
 nums = [2, 2, 3, 2]      binary: 10, 10, 11, 10
 bit 1: 1+1+1+1 = 4 → 4 mod 3 = 1
 bit 0: 0+0+1+0 = 1 → 1 mod 3 = 1
 answer: 11 (binary) = 3
```

That works with 32 counters (O(32 · n) time, O(1) space). The two-mask version does all 32 counters at once: for each bit, `(twos, ones)` stores the count mod 3 as a 2-bit number that goes `00 → 01 → 10 → 00`.

```ts
ones = (ones ^ x) & ~twos;
twos = (twos ^ x) & ~ones;
```

Read it as: "add `x` to `ones`, unless that bit is already in `twos`", then "add `x` to `twos`, unless that bit just landed in `ones`". After three copies, both masks are back to 0 for that bit. After all numbers, `ones` holds the bits whose count is 1 mod 3, which is the answer.

### Splitting into two groups (L3)

XOR everything and you get `a ^ b`, which isn't 0 because `a ≠ b`. Any bit that's set in `a ^ b` is a bit where `a` and `b` differ. Take the lowest one: `lowBit = both & -both`. Split all numbers by that bit. `a` and `b` go into different groups, and both copies of every pair go into the same group. XOR each group, and you get `a` and `b`.

```text
 nums = [1, 2, 1, 3, 2, 5]   XOR of all = 3 ^ 5 = 6 (110)
 lowest set bit = 2 (010)
 bit set:   2, 3, 2      → XOR = 3
 bit clear: 1, 1, 5      → XOR = 5
```

## How to recognise this pattern

- "Every element appears **k times except one**."
- "Use **constant extra space**", which rules out hash maps and counting arrays.
- The values are integers, so bits are available to work with.

Other problems that use the same bit ideas:

- **Missing Number**: XOR all indices `0..n` with all values. The missing one is left over.
- **Find the Duplicate Number** (question 048): has a bit-counting solution as well as the cycle-detection one.
- **Counting Bits** (question 139) and **Number of 1 Bits**: per-bit reasoning and `x & (x - 1)`.

## Approaches

**1. Hash map of counts, O(n) time, O(n) space.** Works for every level. Say it first, then say the interviewer probably wants O(1) space.

**2. Sort, O(n log n) time.** Equal values are next to each other, so walk in steps of 2 (or 3). Either needs a copy or mutates the input.

**3. Math, O(n) time, O(n) space.** `2 × sum(set(nums)) - sum(nums)` for L1, or `(3 × sum(set) - sum) / 2` for L2. Neat, but it uses a set, and the sums can get large.

**4. Bits, O(n) time, O(1) space.** XOR for L1, count bits mod 3 for L2, XOR plus a split for L3.

**How to talk through it:** "A map works but uses O(n) space. XOR cancels pairs, so XOR-ing everything leaves the single number. For three copies, XOR doesn't cancel, so I go bit by bit: the count of 1s at each bit, mod 3, is the answer's bit. For two singles, XOR gives `a ^ b`. A set bit there tells me where they differ, so I split by that bit and XOR each half."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Pairs cancel | XOR everything. |
| L2 | Triples, O(1) space, negatives | Count each bit mod 3. Two masks do all 32 bits at once. Return a signed 32-bit result. |
| L3 | Two singles | XOR gives `a ^ b`. Split by its lowest set bit and XOR each half. Return them sorted. |

### Signed results in JavaScript

JavaScript numbers are 64-bit floats, but `^`, `&`, `|`, `~` and `<<` convert their operands to **32-bit signed** integers and return a 32-bit signed result. So `ones` is already signed. `| 0` is there to make that obvious to a reader.

If you write the 32-counter version, you rebuild the answer with `result |= 1 << bit`. For bit 31, `1 << 31` is `-2147483648`, so the result is correctly negative. If you instead use `>>> 0` or add powers of two as normal numbers, you get `4294967291` instead of `-5`. The tests check this.

### Why `both & -both` is the lowest set bit

In two's complement, `-x` is `~x + 1`. Adding 1 flips the trailing 1s of `~x` back to 0 and sets the first 0, which is exactly the lowest set bit of `x`. Every bit above it is opposite in `x` and `-x`, so `&` leaves only that one bit. It also works when `both` is `-2^31`: the result is `-2^31`, which is a single set bit (bit 31).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function singleNumber(nums: number[]): number {
  let acc = 0;
  for (const x of nums) acc ^= x;
  return acc;
}

export function singleNumberII(nums: number[]): number {
  let ones = 0, twos = 0;
  for (const x of nums) {
    ones = (ones ^ x) & ~twos;
    twos = (twos ^ x) & ~ones;
  }
  return ones | 0;
}

export function singleNumberIII(nums: number[]): [number, number] {
  let both = 0;
  for (const x of nums) both ^= x;
  const lowBit = both & -both;
  let a = 0, b = 0;
  for (const x of nums) { if (x & lowBit) a ^= x; else b ^= x; }
  return a < b ? [a, b] : [b, a];
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `singleNumber` | O(n) | O(1) |
| `singleNumberII` | O(n) (the 32-counter version is O(32n), still linear) | O(1) |
| `singleNumberIII` | O(n), two passes | O(1) |
| Hash map version | O(n) | O(n) |

## Common mistakes

1. **Using XOR for L2.** Three copies don't cancel: `x ^ x ^ x === x`.
2. **Getting an unsigned result in L2,** for example by using `>>>` or adding `2 ** bit`. `-5` must stay `-5`.
3. **Swapping the order of the two mask updates in L2,** or using the old `ones` when updating `twos`. The second line must use the *new* `ones`.
4. **Using the highest set bit in L3 with `Math.log2`.** It fails for negative numbers. `x & -x` is simpler and always works.
5. **Forgetting to sort the pair in L3.** The two groups come out in an order that depends on the bit, not on size.
6. **Testing `(x & lowBit) === 1`.** The result is `lowBit` (or 0), not 1. Compare with 0 instead.
7. **Saying "O(1) space" for a solution that sorts a copy** or builds a set.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | Core behaviour for each level. |
| single element, zero, negatives | Edge cases. 0 as the answer catches "return the first non-zero" shortcuts. |
| 32-bit extremes | `INT_MIN` and `INT_MAX` as the answer and as the repeated value, which stresses sign handling. |
| negative answers in L2 | Catches unsigned results (mistake 2). |
| empty / too short input | The `RangeError` contract. |
| 300 random arrays per level vs a `Map` count | An independent reference. Half use small values (many negatives and zeros), half use the full 32-bit range. |
| 300,000 numbers for L2 | Linear time on a large input. |
| L3 order | `[5, 2, 1, 3, 2, 1]` and `[0, -1]` check the pair comes back smallest first (mistake 5). |
| L3 extremes | `INT_MIN` as one of the singles means `a ^ b` can have bit 31 set (mistake 6). |

## How to test

```bash
cd practice/dsa
npm test -- 138
npx vitest 138                  # watch mode
npx vitest run 138 -t "L2"      # one level
npm run test:solution -- 138
```

## Follow-up questions to expect

- **"Generalise: everything appears k times except one, which appears once."** Count each bit mod `k` (32 counters). The two-mask trick generalises to `ceil(log2 k)` masks, but the counter version is clearer and is what most interviewers want.
- **"The single element appears p times, where p isn't a multiple of k."** Each bit's count mod `k` is then either 0 or `p mod k`. Any non-zero remainder means the bit is set.
- **"Find the missing number in 0..n."** XOR all values with all indices `0..n`. Everything present appears twice and cancels.
- **"The data is spread across many machines."** XOR is associative and commutative, so each machine XORs its part and you XOR the partial results. Bit counts mod 3 also combine by addition. This is a tidy example of a mergeable aggregate, like the ones used in MapReduce combiners.
- **"Where is XOR parity used in real systems?"** RAID 5 stores the XOR of the data blocks on each stripe. If one disk fails, XOR-ing the surviving blocks rebuilds the lost one. It's the same identity as L1.
