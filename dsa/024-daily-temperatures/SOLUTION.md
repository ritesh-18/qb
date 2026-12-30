# 024 · Daily Temperatures: Solution and analysis

## Why interviewers ask this

- **It's the entry point to the monotonic stack.** The brute force is obvious and quadratic. The jump to O(n) needs one insight: some days are "still waiting" for an answer, and they wait in a particular order. Interviewers use it to see if you can find that structure.
- **The pattern is everywhere.** "Next greater element", "previous smaller element", stock span, histogram areas (question 026), and trapping rain water all use it. Once you see it here, you'll recognise the others.
- **It's a good test of amortised analysis.** There's a `while` loop inside a `for` loop, and you need to explain why it's still O(n).

**At SDE-2 level, they expect you to:** state the brute force, reach the monotonic stack with little or no help, prove the O(n) bound in one sentence, and adapt it to the online stock-span version.

## The key idea

Keep a stack of **indices of days that haven't found a warmer day yet**. Their temperatures are decreasing from bottom to top, because a warmer day would have already resolved the cooler ones below it.

When a new day arrives, it's the answer for every waiting day that is cooler. Pop them and record the distance.

```
 temps: 73 74 75 71 69 72 76 73
 i=0 73   stack: [0]
 i=1 74   74>73: answer[0]=1          stack: [1]
 i=2 75   75>74: answer[1]=1          stack: [2]
 i=3 71                               stack: [2,3]
 i=4 69                               stack: [2,3,4]
 i=5 72   72>69: answer[4]=1
          72>71: answer[3]=2          stack: [2,5]
 i=6 76   76>72: answer[5]=1
          76>75: answer[2]=4          stack: [6]
 i=7 73                               stack: [6,7]
 end: 6 and 7 never found a warmer day → 0
```

**Why O(n):** every index is pushed once and popped at most once. The inner `while` loop runs at most n times **in total**, across the whole scan.

## How to recognise this pattern

- "For each element, find the **next** (or previous) element that is **greater** (or smaller)."
- "How far until...", "how many consecutive days before...", "the first bar shorter than this one".
- A brute force with a nested scan that stops at the first element satisfying a comparison.

Other problems: 496 and 503 Next Greater Element (question 027), 901 Online Stock Span (L3 here), 84 Largest Rectangle in Histogram (question 026), 42 Trapping Rain Water.

## Approaches

**1. Brute force: scan forward.** O(n²) time, O(1) extra space.

```
for i: for j from i+1: if temps[j] > temps[i]: answer[i] = j - i; break
```

**2. Better: scan backwards with jumps.** Walk from the right. To find the next warmer day for `i`, start at `j = i + 1` and, while `temps[j] <= temps[i]`, jump to `j + answer[j]` (stopping if `answer[j]` is 0). It's O(n) amortised and needs no stack, which is a nice alternative if asked for O(1) extra space besides the output.

**3. Optimal and most common: a monotonic stack.** O(n) time, O(n) space.

```
for i in 0..n-1:
  while stack not empty and temps[stack.top] < temps[i]:
    j = stack.pop(); answer[j] = i - j
  stack.push(i)
```

**How to talk through it:** "Scanning forward from every day repeats work. Days that are still waiting form a decreasing sequence, so a new temperature resolves a block of them from the top. That's a stack, and each day is pushed and popped once, so it's linear."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Correct answers | Any approach, including the brute force. |
| L2 | O(n) on 200k days | Monotonic stack of **indices**, popping on **strictly** greater. |
| L3 | Online, look backwards | Stack of `[price, span]` pairs. Popping merges the span of each absorbed block. |

### Why store indices, not temperatures?

The answer is a distance, so you need positions. The temperature is always available as `temps[index]`.

### Strict versus non-strict comparison

L2 pops when `temps[top] < t`, so equal temperatures stay on the stack and wait for something strictly warmer. L3 pops when `price[top] <= price`, because equal prices **are** included in the span. The comparison operator is the whole difference between those two problems, and getting it wrong passes most random tests but fails on duplicates. That's why both levels have explicit duplicate tests.

### How the stock spanner works

When today's price is higher than or equal to a stored price, every day covered by that stored entry is also covered by today. So pop the entry and add its span to today's. The stack holds only the prices that could still stop a future span, in decreasing order. Each price is pushed once and popped once, so the total work over n calls is O(n).

## Solution

See [`solution/index.ts`](./solution/index.ts).

```ts
export function dailyTemperatures(temps: number[]): number[] {
  const answer = new Array<number>(temps.length).fill(0);
  const waiting: number[] = [];
  for (let i = 0; i < temps.length; i++) {
    const t = temps[i]!;
    while (waiting.length > 0 && temps[waiting[waiting.length - 1]!]! < t) {
      const j = waiting.pop()!;
      answer[j] = i - j;
    }
    waiting.push(i);
  }
  return answer;
}

next(price: number): number {
  let span = 1;
  while (this.stack.length > 0 && this.stack[this.stack.length - 1]![0] <= price) {
    span += this.stack.pop()![1];
  }
  this.stack.push([price, span]);
  return span;
}
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `dailyTemperatures` | O(n) total | O(n) for the stack and output |
| `StockSpanner.next` | amortised O(1), worst case O(n) for one call | O(n) over the stream |

## Common mistakes

1. **Pushing temperatures instead of indices**, then having no way to compute the distance.
2. **Using `<=` in L2**, which resolves a day with an equal temperature. `[70, 70, 71]` then gives `[1, 1, 0]` instead of `[2, 1, 0]`.
3. **Using `<` in L3**, which stops the span at an equal price. `[5, 5, 5]` should give `[1, 2, 3]`.
4. **Claiming the nested loop is O(n²).** Count pushes and pops instead of loop iterations.
5. **Forgetting to fill the answer with 0** for days that are still on the stack at the end.
6. **In L3, storing only prices** and then walking back day by day to count the span, which is O(n) per call on rising prices.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| standard example | The README example. |
| increasing and decreasing runs | Every day resolved at once, or none at all (mistake 5). |
| strictly warmer | Mistake 2. |
| empty, one day, negatives | Edge cases. |
| 300 random arrays vs brute force | The forward-scan reference is simple and obviously correct. |
| 200,000 decreasing days, and 200,000 equal days | Both make the brute force quadratic. The equal run also checks the stack keeps equal values. |
| very large values | No assumptions about the temperature range (no fixed-size bucket arrays). |
| stock span example and equal prices | The L3 contract and mistake 3. |
| separate instances | No shared static state. |
| random streams vs brute force | Full behaviour against a simple backward walk. |
| 200,000 rising prices | Mistake 6. |

## How to test

```bash
cd practice/dsa
npm test -- 024
npx vitest 024                  # watch mode
npx vitest run 024 -t "L2"      # one level
npm run test:solution -- 024
```

## Follow-up questions to expect

- **"Temperatures are only between 30 and 100. Can you use that?"** Scan from the right and keep `nextIndex[t]` for every temperature value. For each day, look at all warmer temperatures (at most 70 of them) and take the nearest index. That's O(n · W) where W is the range, which is fine for small ranges. It's how the problem was first intended to be solved.
- **"Find the previous warmer day instead."** Scan left to right, pop while the top is not warmer, and the remaining top is the answer. Or scan right to left with the same code as L2.
- **"The data is a stream of sensor readings across many cities."** Keep one stack per city. Memory is bounded by the length of each city's decreasing run, which can be large after a long cooling period, so cap the stack or keep only the last N days if the business allows it.
- **"Stock span over the last k days only."** Clamp the span at k, and drop stack entries older than k days from the bottom. A deque handles that, because you remove from both ends.
- **"Why not a heap or a sorted structure?"** It would give O(n log n). The monotonic stack exploits the fact that only the nearest warmer day matters, which a heap ignores.
