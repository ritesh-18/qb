# 13 · Find the Missing Number from 1 to 100

## The puzzle

You are given a list of 99 distinct numbers. Each is between 1 and 100, so exactly one number from 1 to 100 is missing. The list is in no particular order.

Find the missing number. You may read the list only once, and you should use only a constant amount of extra memory (a few variables, no extra array or set).

This is asked as a puzzle and also as a warm-up coding question.

## Hints

<details><summary>Hint 1</summary>

Sorting works but takes O(n log n) time. A set or boolean array works in O(n) time but uses O(n) memory. You can do better on memory.

</details>

<details><summary>Hint 2</summary>

You know exactly what the full list should add up to. How does the actual sum differ from it?

</details>

<details><summary>Hint 3</summary>

If you are worried about the sum getting too large for an integer type, look at XOR. XOR of a number with itself is 0.

</details>

## Solution

<details><summary>Show the solution</summary>

### Method 1: sum

The sum of 1 to 100 is 100 × 101 / 2 = 5050. (Gauss's pairing: 1 + 100, 2 + 99, ..., 50 + 51 gives 50 pairs of 101.)

Add up the 99 numbers you have. The missing number is

missing = 5050 − (sum of the list)

Example: if 37 is missing, the list adds to 5050 − 37 = 5013, and 5050 − 5013 = 37.

For a general n: missing = n(n + 1)/2 − sum.

- Time: O(n), one pass.
- Extra memory: O(1).

**Overflow note.** In languages with fixed-size integers, n(n + 1)/2 can overflow. In a signed 32-bit integer the largest value is about 2.1 billion, so the final sum overflows once n is above 65,535. Worse, the intermediate product n × (n + 1) overflows before you divide by 2, once n is above 46,340. In TypeScript, numbers are 64-bit floats and are exact up to 2⁵³, so this is not a problem until n is in the tens of millions. You can also avoid overflow by computing the difference as you go: start with `diff = 0` and for each index i (1 to n − 1) add `i − list[i − 1]`, then add n at the end.

### Method 2: XOR

XOR (written ⊕) has these properties:

- a ⊕ a = 0
- a ⊕ 0 = a
- the order does not matter

So XOR all numbers from 1 to 100 together, and XOR in every number in the list. Every number that appears in both cancels out. Only the missing number is left.

missing = (1 ⊕ 2 ⊕ ... ⊕ 100) ⊕ (list[0] ⊕ list[1] ⊕ ... ⊕ list[98])

XOR never overflows, because it works bit by bit.

```ts
function findMissing(nums: number[], n: number): number {
  let x = 0;
  for (let i = 1; i <= n; i++) x ^= i;
  for (const v of nums) x ^= v;
  return x;
}
```

### Comparison

| Method | Time | Extra memory | Overflow risk | Notes |
|---|---|---|---|---|
| Sort, then scan | O(n log n) | O(1) to O(n) | None | Changes the input |
| Boolean array or set | O(n) | O(n) | None | Simplest to read |
| Sum formula | O(n) | O(1) | Yes for large n in fixed-size ints | Easiest to explain |
| XOR | O(n) | O(1) | None | Best answer for fixed-size ints |

I checked the example (37 missing gives 5013) and the XOR approach on 1 to 100 with a short script.

</details>

## Why it's asked, and what they look for

This is one of the most common warm-ups in Indian interviews, at every level. At SDE-2, a correct answer alone is not enough. Interviewers check:

- **Thinking about constraints.** Do you ask about memory and whether you may modify the input?
- **Edge cases.** What if the missing number is 1 or 100? (Both methods handle it.) What if the input could be empty?
- **Overflow awareness.** Mentioning overflow, and XOR as the fix, is what separates an SDE-2 answer from a fresher answer.
- **Generalising.** Can you handle two missing numbers, or one missing and one duplicated?

The same idea is used in practice: checksums detect missing or changed data by comparing an expected total with the actual total, which is how a data pipeline can check that no records were dropped.

## How to talk through it in the interview

1. Clarify: "Numbers are distinct? Exactly one missing? Can I modify the array? Memory limit?"
2. Give the simple answer first: "A set works in O(n) time and O(n) memory."
3. Improve: "I know the expected sum, n(n + 1)/2. Missing = expected − actual. O(1) memory."
4. Raise overflow yourself and offer XOR.
5. Write the code and test with missing = 1, missing = n, and a middle value.

## Variants

1. **Two numbers missing.** Use the sum and the sum of squares. Let S = expected sum − actual sum = x + y, and Q = expected sum of squares − actual sum of squares = x² + y². Then (x − y)² = 2Q − S², so x − y = √(2Q − S²), and you solve for x and y. Example: 1 to 10 with 3 and 7 missing gives S = 10 and Q = 58, so (x − y)² = 116 − 100 = 16 and x − y = 4, giving x = 7 and y = 3. (There is also an XOR version: XOR everything to get x ⊕ y, then split the numbers by any set bit.)
2. **One missing and one duplicated** (a list of 100 numbers from 1 to 100). Let D = actual sum − expected sum = dup − missing, and E = actual sum of squares − expected = dup² − missing². Then dup + missing = E / D, and you can solve.
3. **Numbers are in a sorted array.** Use binary search: at index i (0-based), if `arr[i] == i + 1` the gap is to the right, otherwise it is at i or to the left. O(log n).

## Practise it

1. Solve it with the sum formula and with XOR in TypeScript. Write tests for missing = 1, 50 and 100.
2. Explain overflow in one sentence, and say why XOR does not have the problem.
3. Work out variant 1 on paper for 1 to 10 with 2 and 9 missing. (S = 11, Q = 85, (x − y)² = 170 − 121 = 49, so x − y = 7, giving 9 and 2.)
4. Code variant 3 and test it on an array of length 1.
