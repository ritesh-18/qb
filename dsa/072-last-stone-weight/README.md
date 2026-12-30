# 072 · Last Stone Weight

**Topic:** heap · **Asked at:** Amazon, Google, Microsoft (a common warm-up for priority queues)

You have a pile of stones with positive integer weights. Repeatedly take the two heaviest stones and smash them together. Equal stones destroy each other; otherwise the lighter one is destroyed and the heavier one loses the lighter one's weight. Report what is left. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 072                  # your code
npm run test:solution -- 072     # the reference solution
```

---

## L1 · Simulate the smashing

```ts
lastStoneWeight([2, 7, 4, 1, 8, 1]); // 1
// smash 8 and 7 → 1     pile: 2 4 1 1 1
// smash 4 and 2 → 2     pile: 2 1 1 1
// smash 2 and 1 → 1     pile: 1 1 1
// smash 1 and 1 → gone  pile: 1
```

- `lastStoneWeight(stones: number[]): number`.
- Each turn, take the two heaviest stones `y >= x`. If `x === y`, both are destroyed. Otherwise the `x` stone is destroyed and the `y` stone now weighs `y - x` and goes back on the pile.
- Stop when at most one stone is left. Return its weight, or `0` if no stones are left (including when `stones` is empty).
- Every weight must be a positive integer, or the function throws a `RangeError`.
- Don't change the caller's array.

| stones | result |
| --- | --- |
| `[2, 7, 4, 1, 8, 1]` | `1` |
| `[1]` | `1` |
| `[5, 5]` | `0` |
| `[]` | `0` |

## L2 · Big piles

- Up to 200,000 stones, each weighing up to 10⁹. The test has a 1.5 s limit.
- Each turn must cost **O(log n)**, so the whole run is O(n log n). Sorting the pile every turn, or inserting the new stone into a sorted array, is too slow.

## L3 · Last Stone Weight II: you choose the pairs

Now you may smash **any** two stones each turn (same smashing rule). Return the **smallest possible** weight of the last stone, or `0` if you can destroy them all.

```ts
lastStoneWeightII([2, 7, 4, 1, 8, 1]); // 1
lastStoneWeightII([31, 26, 33, 21, 40]); // 5
```

- `lastStoneWeightII(stones: number[]): number`.
- Constraints: at most 30 stones, each weight from 1 to 100. Same `RangeError` rule as L1 for weights that are not positive integers.
- The heap does not help here. Think about what the final weight really is.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
