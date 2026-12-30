# 075 · Task Scheduler

**Topic:** heap / greedy · **Asked at:** Meta, Amazon, Uber, Atlassian (CPU scheduling, rate-limited job queues)

A CPU runs one task per time slot. Each task has a label, and two runs of the **same** label must be at least `n` slots apart. In any slot the CPU may also sit idle. Find the shortest total time to run every task. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 075                  # your code
npm run test:solution -- 075     # the reference solution
```

---

## L1 · Shortest total time

```ts
leastInterval(['A', 'A', 'A', 'B', 'B', 'B'], 2); // 8
// A B idle A B idle A B
leastInterval(['A', 'A', 'A', 'B', 'B', 'B'], 0); // 6  (no cooldown)
leastInterval(['A', 'C', 'A', 'B', 'D', 'B'], 1); // 6  (A B A B C D, no idle needed)
```

- `leastInterval(tasks: string[], n: number): number`.
- `tasks` is a list of labels (any non-empty strings). Each entry is one run that takes exactly one slot. The order of `tasks` does not matter: you choose the order.
- If a label runs in slot `i`, it can't run again before slot `i + n + 1`.
- Return the minimum number of slots, counting idle slots. An empty list returns `0`.
- `n` must be an integer `>= 0`, or the function throws a `RangeError`.

## L2 · Huge cooldowns

- `n` can now be as large as 10⁹, and `tasks` can have 100,000 entries. The answer can be around 10¹⁴, which is still an exact JavaScript number.
- Simulating slot by slot is far too slow. Aim for **O(T)** time, where T is the number of tasks, by working out the answer directly from the label counts.
- The tests have a 1.5 s limit.

## L3 · Produce the schedule

```ts
schedule(['A', 'A', 'A', 'B', 'B', 'B'], 2);
// ['A', 'B', null, 'A', 'B', null, 'A', 'B']   (one valid answer)
```

- `schedule(tasks: string[], n: number): (string | null)[]` returns an actual schedule: one entry per slot, a label or `null` for idle.
- It must run every task exactly once, respect the cooldown, and have the minimum length (so it equals `leastInterval(tasks, n)` and never ends with `null`).
- Any valid minimum schedule is accepted. The tests check the rules, not one exact answer.
- Same `RangeError` rule for `n`. You may assume the schedule has at most 1,000,000 slots.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
