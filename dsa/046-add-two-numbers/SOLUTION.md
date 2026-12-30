# 046 · Add Two Numbers: Solution and analysis

## Why interviewers ask this

- **It's the classic "can you write a clean linked-list loop" question.** The algorithm is primary-school addition. What's being tested is whether you can walk two lists of different lengths at once, handle the carry, and not lose the last digit.
- **It shows whether you use a dummy head.** Candidates without one write three special cases for "is the result empty yet?". Candidates with one write a single loop.
- **The follow-ups test real thinking.** "What if the digits are in the other order?" (L2) forces you to deal with a list you can only walk forwards. "Now multiply" (L3) checks that you can turn a paper algorithm into index arithmetic.
- **It's real.** Arbitrary-precision arithmetic (Java's `BigInteger`, JavaScript's `BigInt`, Python's `int`, the GMP library) stores numbers as arrays of "digits" (usually in base 2^32 instead of 10) and runs exactly these loops. Payment and crypto systems that must never lose precision rely on them.

**At SDE-2 level, they expect you to:** write L1 in about 10 minutes with no bugs, explain at least two ways to do L2 (stacks, or reverse a copy) with their trade-offs, and sketch L3.

## The key idea

Least-significant digit first is the order in which you add on paper: right to left. So walk both lists together and carry.

```
  a:   2 → 4 → 3          (342)
  b:   5 → 6 → 4          (465)
       ─────────
 sum:  7   10  7
       7 → 0 → 8          carry 1 moves from the tens slot into the hundreds slot
```

The loop condition is the whole trick: **keep going while `a` or `b` or `carry` is non-zero.** That one line handles different lengths and the final carry digit.

A **dummy head** (a fake node in front of the result) means you always append to `tail.next` and never check whether the result list is empty. Return `dummy.next`.

## How to recognise this pattern

- "Numbers stored as linked lists / arrays of digits." "Too large for a 64-bit integer." That means digit-by-digit arithmetic with a carry.
- "Build a new list from one or two existing lists." That means a dummy head plus a `tail` pointer.
- "Process the list from the back, but it's singly linked." That means a stack, reversing a copy, or recursion.

Other problems using the same tools: **Plus One** (LeetCode 66 / 369), **Add Strings** (415), **Multiply Strings** (43), **Merge Two Sorted Lists** (dummy head), **Palindrome Linked List** (processing from the back).

## Approaches

**Brute force: convert to a number, add, convert back.**
```
x = digits → Number; y = digits → Number; return digits(x + y)
```
O(n) time, but **wrong** beyond 15 to 16 digits, because `Number` loses precision after 2^53. With `BigInt` it works, but an interviewer will say "you can't use BigInt", because then there's nothing to test.

**Better (L1): simulate paper addition.**
```
while a or b or carry:
    sum = digit(a) + digit(b) + carry
    append sum % 10; carry = sum ≥ 10
```
O(max(m, n)) time, O(1) extra space besides the output. This is optimal: every digit has to be read.

**L2 options, from simple to clever:**
1. *Reverse both lists, add as in L1, reverse the result.* O(m + n). But it changes the inputs, unless you reverse copies.
2. *Push the digits on two stacks (arrays), pop and add, and prepend each new digit to the result.* O(m + n) time and space. Prepending (`head = new ListNode(d, head)`) means the result comes out most-significant first without a final reverse. This is the reference solution.
3. *Recursion:* pad the shorter list, recurse to the end, return the carry upwards. Elegant, but it uses O(n) call stack, and a 100,000-digit input will crash with "Maximum call stack size exceeded" in Node.
4. *O(1) extra space:* count lengths, add aligned digits without carrying into a result list, then do a second pass to fix carries. Mention it. Few people write it in an interview.

**How to talk through it:** "Converting to a number fails on precision, so I'll add digit by digit like on paper. The digits are already in the right order for that, so it's one pass with a carry. For the forward order I need to see the last digit first, so I'll use stacks; recursion would also work but risks the stack on long inputs."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Add, reverse order | One loop, `while (a \|\| b \|\| carry)`, dummy head. |
| L2 | Add, forward order, 100k digits | Copy digits into arrays, add from the end, **prepend** to the result. No recursion, inputs untouched. |
| L3 | Multiply | Grade-school: `a[i] × b[j]` goes into slot `i + j`. Strip leading zeros at the end. |

**Why not change the inputs?** In an interview, reversing the input lists in place is often accepted. But mention that it has side effects: a caller who still holds the list now sees it reversed. The tests here check the inputs afterwards, so you have to be deliberate.

**Why slot `i + j` in multiplication?** Digit `i` of `a` is worth `10^i` and digit `j` of `b` is worth `10^j`, so their product is worth `10^(i+j)`. The result has at most `m + n` digits.

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function addTwoNumbers(a: ListNode | null, b: ListNode | null): ListNode | null {
  const dummy = new ListNode();
  let tail = dummy;
  let carry = 0;
  while (a || b || carry) {
    const sum = (a ? a.val : 0) + (b ? b.val : 0) + carry;
    carry = sum >= 10 ? 1 : 0;
    tail.next = new ListNode(sum % 10);
    tail = tail.next;
    a = a ? a.next : null;
    b = b ? b.next : null;
  }
  return dummy.next;
}

// L2: stacks + prepend
while (i >= 0 || j >= 0 || carry) {
  const sum = (i >= 0 ? da[i--]! : 0) + (j >= 0 ? db[j--]! : 0) + carry;
  carry = sum >= 10 ? 1 : 0;
  head = new ListNode(sum % 10, head);
}

// L3: grade-school multiplication into an array of m + n slots
for (let i = 0; i < da.length; i++) {
  let carry = 0;
  for (let j = 0; j < db.length; j++) {
    const cur = out[i + j]! + da[i]! * db[j]! + carry;
    out[i + j] = cur % 10;
    carry = Math.floor(cur / 10);
  }
  // push any remaining carry into out[i + db.length], out[i + db.length + 1], ...
}
// least-significant first, so leading zeros sit at the end of `out`: trim them, keep one digit
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `addTwoNumbers` | O(max(m, n)) | O(1) besides the output |
| `addTwoNumbersForward` | O(m + n) | O(m + n) for the digit arrays |
| `multiplyTwoNumbers` | O(m × n) | O(m + n) |

## Common mistakes

1. **Stopping when both lists end but forgetting the carry.** `99 + 1` comes out as `00` instead of `100`. Putting `carry` in the loop condition fixes it.
2. **Stopping when the shorter list ends.** Use `a ? a.val : 0` rather than requiring both lists to exist.
3. **Converting to `Number`.** It silently loses digits after about 16 digits.
4. **Recursion for L2 on long inputs.** Works on LeetCode-sized inputs, crashes at 100,000 digits.
5. **Reversing the input lists in place** and not restoring them. The caller's data changes.
6. **Leaving leading zeros in the product.** `999 × 0` must be `[0]`. Trim the high end but keep at least one digit.
7. **Forgetting `Math.floor`** in the multiplication carry. In JavaScript, `17 / 10` is `1.7`, not `1`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| 342 + 465 | The basic example. |
| 9999 + 1, 5 + 5 | Carry chains and the final carry node (mistake 1). |
| zero cases | `[0]` inputs, different lengths (mistake 2). |
| new nodes, inputs unchanged | No aliasing: the result shares no nodes with the inputs. |
| 300 random pairs vs BigInt | The brute-force reference catches any arithmetic slip. |
| forward: 7243 + 564, 99 + 1 | The new head digit created by a final carry. |
| forward random, inputs unchanged | Catches in-place reversal (mistake 5). |
| 100,000-digit forward add | Catches recursion (mistake 4) and anything slower than linear. |
| 123 × 456, 99 × 99 | Multiplication carries and length growth. |
| times zero | Leading-zero trimming (mistake 6). |
| 200 random products vs BigInt | Correctness across sizes. |

## How to test

```bash
cd practice/dsa
npm test -- 046
npx vitest 046                  # watch mode
npx vitest run 046 -t "L2"      # one level
npm run test:solution -- 046
```

## Follow-up questions to expect

- **"Why base 10? What would a real BigInt library do?"** Use a much bigger base, such as 2^32 or 10^9, per array element. Each loop step then handles 9 decimal digits instead of 1, so it's roughly 9 times fewer steps. Base 10^9 keeps printing easy; base 2^32 makes multiplication and shifts cheaper.
- **"Multiplication is O(n²). Can you do better?"** Karatsuba's algorithm is O(n^1.585) and is used by real libraries above a size threshold. For very large numbers, FFT-based multiplication is about O(n log n). For interview-sized inputs, grade-school is faster because of lower constants.
- **"Do L2 in O(1) extra space without changing the inputs."** Find both lengths, then walk them aligned and write digit sums (possibly ≥ 10) into a new list. Then fix carries in a second pass. Because the list is forward-order, a carry moves towards the head, so you track the last node that isn't a 9: a carry turns it +1 and every 9 after it into 0.
- **"Support negative numbers."** Store a sign separately. Adding numbers with different signs becomes subtraction of the smaller magnitude from the larger, so you also need a compare function and a subtract-with-borrow loop.
- **"What if the lists are streams that arrive digit by digit?"** Least-significant first is streamable: you can output each digit as soon as both inputs give one. Most-significant first isn't, because a carry can ripple back to the start (`999...9 + 1`), so you must buffer.
