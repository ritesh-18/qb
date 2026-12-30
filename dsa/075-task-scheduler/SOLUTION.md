# 075 · Task Scheduler: Solution and analysis

## Why interviewers ask this

- **It has a greedy heap solution and a one-line formula, and interviewers want both.** Most candidates find the heap simulation. Strong candidates then see that the most frequent task decides the answer and derive the O(T) formula. Being able to explain *why* the formula is right, with a picture, is what the interviewer is really checking.
- **It is a real scheduling problem.** "Don't run the same job type again within n seconds" is how per-key rate limits, retry back-off for the same customer, and "don't hit the same shard twice in a row" policies look. Job runners that respect per-key cooldowns face the same trade-off between idle time and fairness.
- **L3 tests whether you can turn a counting argument back into a construction.** Knowing the minimum length is one thing; producing a schedule that hits it is the version you'd actually ship.

**At SDE-2 level, they expect you to:** reach the heap simulation quickly, derive the formula with the "frame" picture, handle the case where there are more tasks than gaps (no idle at all), and produce a real schedule when asked.

## The key idea

Let `maxCount` be how often the most frequent label appears. That label alone forces a frame:

```text
n = 2, tasks: A A A B B B C

A _ _ | A _ _ | A          (maxCount - 1) = 2 blocks of (n + 1) = 3 slots, then the last A
A B _ | A B _ | A B        B also appears maxCount times, so it adds one slot at the end
A B C | A B _ | A B        other tasks fill the gaps; one gap stays idle

length = (maxCount - 1) * (n + 1) + numMax     = 2 * 3 + 2 = 8
```

`numMax` is how many labels tie for `maxCount`; each of them needs a slot in the last block.

If there are more tasks than gaps, the frame is not the limit any more: you can widen the blocks and place every task with no idle slot at all, so the answer is just the number of tasks. Together:

```text
answer = max(tasks.length, (maxCount - 1) * (n + 1) + numMax)
```

## How to recognise this pattern

- "Same type must be at least n apart", "cooldown", "no two adjacent equal" (Reorganize String is this problem with n = 1).
- You choose the order, and you want the shortest schedule or to know if one exists.
- The most frequent item is the bottleneck. When you see that, count frequencies first.

Other problems with the same idea: Reorganize String, Rearrange String k Distance Apart, Distant Barcodes, and 072 Last Stone Weight for the "always take the biggest" heap loop.

## Approaches

| Approach | Time | Notes |
| --- | --- | --- |
| Try every order | Exponential | Only for checking tiny cases (the test file does this). |
| Simulate slot by slot with a max-heap and a cooldown queue | O(answer · log L) | L = number of distinct labels. Correct, but the answer can be 10¹⁴ when n is huge. |
| Simulate in rounds of n + 1 slots | O(T · log L) plus idle maths | Pops up to n + 1 labels per round. Still slow if n is huge and labels are few. |
| **Counting formula** | **O(T)** | Count labels, find `maxCount` and `numMax`, apply the formula. |

```text
counts = frequency of each label
maxCount = max(counts); numMax = number of labels with that count
return max(T, (maxCount - 1) * (n + 1) + numMax)
```

**How to talk through it in an interview:** "Each slot, I should run the available task with the most copies left, because it is the one most likely to cause idle time later. That's a max-heap plus a queue of tasks cooling down." Write that. Then: "the time is driven by the most frequent task. Let me draw the frame." Draw `A _ _ A _ _ A`, fill the gaps, and the formula appears. Finish with the `max(T, …)` case.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Minimum length | Either approach. Validate `n`. Empty list returns 0. |
| L2 | n up to 10⁹, 100,000 tasks | The formula. Simulation would need about 10¹⁴ steps. |
| L3 | Return a real schedule | Greedy simulation: max-heap of `(remaining, label)` plus a FIFO cooldown queue. Its length always equals the formula. |

### Why the greedy schedule in L3 is optimal

Always running the available label with the most copies left keeps the counts as even as possible, so the most frequent labels never get stuck at the end with only idle slots between them. The formula gives a lower bound that no schedule can beat; the random test checks that the greedy schedule reaches it on every input it tries. In an interview, the frame picture plus "greedy fills the frame" is enough of an argument.

### Why the cooldown queue is a plain FIFO

Every label that runs gets the same cooldown `n + 1`, so labels leave the queue in the order they entered. No second heap is needed. The solution keeps an index `head` instead of calling `shift()`, because `shift()` on a JavaScript array is O(length).

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function leastInterval(tasks: string[], n: number): number {
  checkN(n);
  if (tasks.length === 0) return 0;
  const counts = countLabels(tasks);
  let maxCount = 0, numMax = 0;
  for (const c of counts.values()) {
    if (c > maxCount) { maxCount = c; numMax = 1; }
    else if (c === maxCount) numMax++;
  }
  return Math.max(tasks.length, (maxCount - 1) * (n + 1) + numMax);
}

// L3, the main loop
while (heap.size > 0 || head < cooling.length) {
  while (head < cooling.length && cooling[head]!.readyAt <= time) heap.push(cooling[head++]!.item);
  if (heap.size > 0) {
    const item = heap.pop();                 // most copies left; ties by label
    out.push(item.label);
    item.left--;
    if (item.left > 0) cooling.push({ item, readyAt: time + n + 1 });
  } else {
    out.push(null);                          // everything is cooling down
  }
  time++;
}
```

The loop stops as soon as nothing is left in the heap or the queue, so the schedule never ends with an idle slot.

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `leastInterval` | O(T) | O(L) for the counts |
| `schedule` | O(S · log L), S = schedule length | O(S + L) |

## Common mistakes

1. **Forgetting the `max(tasks.length, …)`.** With many different labels and small n, the frame formula gives a number *smaller* than the number of tasks, which is impossible.
2. **Forgetting `numMax`.** If A and B both appear `maxCount` times, the last block holds both: `+ numMax`, not `+ 1`.
3. **Using `n` instead of `n + 1` for the block size.** The block holds the task itself plus `n` cooldown slots.
4. **Simulating slot by slot when n is huge.** Fine for L1, hopeless for L2.
5. **In the simulation, putting a task back on the heap right away** instead of after its cooldown, or using `shift()` in a hot loop.
6. **Ending the L3 schedule with idle slots** because the loop runs for a fixed number of rounds instead of until all work is done.
7. **Assuming labels are single letters** and using an array of 26 counters. The README allows any string; use a `Map`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| worked examples | Idle needed, no cooldown, and gaps filled exactly. |
| empty and single task | Boundaries. |
| one label repeated | The pure frame: `A _ _ A _ _ A`. |
| enough tasks fill every gap | Mistake 1. |
| multi-character labels | Mistake 7. |
| invalid n | `RangeError` for negative and fractional values. |
| exhaustive search on small inputs | A depth-first search over every choice proves the formula on 120 random cases. |
| n = 1e9, answer about 1e14 | Mistake 4, and that the arithmetic stays exact. |
| 100,000 tasks, n = 1e9 | The formula, checked against an independent count. |
| 100,000 distinct labels | Mistake 1 at scale: no idle at all. |
| L3 example, empty, n = 0, forced idle | The schedule format and the rules. |
| random schedules | Every rule checked, and the length must equal `leastInterval`. |
| 100,000-task schedule | The heap and queue stay fast. |

## How to test

```bash
cd practice/dsa
npm test -- 075
npx vitest 075                  # watch mode
npx vitest run 075 -t "L2"      # one level
npm run test:solution -- 075
```

## Follow-up questions to expect

- **"Tasks must run in the given order (no reordering)."** Then there is no choice to make: walk the list, keep a map from label to the next allowed slot, and jump the clock forward when needed. O(T) with a hash map. This is the version real per-key rate limiters implement.
- **"Each label has its own cooldown."** The formula no longer applies. Use the simulation with a min-heap of `(readyAt, item)` for the cooling tasks instead of a FIFO, and jump the clock to the next `readyAt` when everything is cooling.
- **"There are m CPUs."** Each slot can run up to m different labels. The frame idea still gives a lower bound (`(maxCount - 1) * (n + 1) + numMax` and `ceil(T / m)`), and the greedy simulation pops up to m labels per slot.
- **"Tasks arrive over time, not all at once."** It becomes an online scheduling problem. Keep the heap and the cooldown queue, push arrivals as they come, and run the greedy loop each tick. You can't promise the offline minimum any more, so talk about fairness (avoid starving a label) and queue limits instead.
- **"Can you do it with a fixed-size array?"** If labels are known to be `A`–`Z`, a 26-entry count array replaces the map, and finding `maxCount` is O(26).
