# 134 · Gas Station

**Topic:** greedy · **Asked at:** Amazon, Google, Microsoft, Uber, Ola

There are `n` gas stations on a circular road. Station `i` gives you `gas[i]` units of fuel, and driving from station `i` to station `i + 1` (wrapping from the last back to `0`) burns `cost[i]` units. Your tank is unlimited but starts **empty**. Find a station where you can start and drive all the way around once, back to the start. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 134                  # your code
npm run test:solution -- 134     # the reference solution
```

**Input:** two arrays `gas` and `cost` of the same length, with non-negative integers.
**Output:** a station index (L1, L2) or a list of indices (L3).
**Constraints:** `1 <= n <= 200,000`, `0 <= gas[i], cost[i] <= 10^4`.

**The rule for a trip:** start at station `s` with an empty tank. At each station, first add `gas[i]`, then drive to the next station, which uses `cost[i]`. The tank may reach exactly 0, but it must never go below 0.

---

## L1 · Find a starting station

```ts
export function canCompleteCircuit(gas: number[], cost: number[]): number;
```

- Return the **smallest** index from which the full circle is possible, or `-1` if there is none.
- If the arrays have different lengths, or are empty, throw a `RangeError`.

```ts
canCompleteCircuit([1, 2, 3, 4, 5], [3, 4, 5, 1, 2]); // 3
canCompleteCircuit([2, 3, 4], [3, 4, 3]);             // -1  (not enough fuel in total)
canCompleteCircuit([1, 1], [1, 1]);                   // 0   (both work; 0 is smaller)
```

## L2 · One pass

- `canCompleteCircuit` must run in **O(n) time and O(1) extra space**.
- The tests include a case with 200,000 stations built so that trying every start and simulating the trip takes about n² / 2 steps. That must not time out.

## L3 · Every valid start

```ts
export function allValidStarts(gas: number[], cost: number[]): number[];
```

- Return **every** index from which the full circle is possible, in increasing order. Return `[]` if there are none.
- Same input validation as L1.
- Must run in **O(n) time** (O(n) extra space is fine).

```ts
allValidStarts([1, 1], [1, 1]);       // [0, 1]
allValidStarts([2, 1], [1, 1]);       // [0, 1]
allValidStarts([1, 2, 3], [2, 2, 2]); // [1, 2]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
