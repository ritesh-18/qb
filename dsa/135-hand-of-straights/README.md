# 135 · Hand of Straights

**Topic:** greedy, hashing, sorting · **Asked at:** Google, Amazon, Microsoft, Swiggy

You hold a hand of cards, each with an integer value. Decide whether you can split the **whole** hand into groups of exactly `groupSize` cards, where each group is a run of consecutive values (like `4, 5, 6`). Every card must be used exactly once. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 135                  # your code
npm run test:solution -- 135     # the reference solution
```

**Input:** `hand`, an array of integers (they can be negative, and duplicates are common), and `groupSize`.
**Output:** a boolean (L1, L2) or a list of groups (L3).
**Constraints:** `0 <= hand.length <= 200,000`, `-10^9 <= hand[i] <= 10^9`, `groupSize` is an integer, at least 1.

---

## L1 · Can the hand be split?

```ts
export function isNStraightHand(hand: number[], groupSize: number): boolean;
```

- Return `true` if the hand can be split into groups of `groupSize` consecutive values.
- `groupSize` must be an integer `>= 1`. Otherwise throw a `RangeError`.
- An empty hand can be split (into zero groups): return `true`.
- Do not modify the input array.

```ts
isNStraightHand([1, 2, 3, 6, 2, 3, 4, 7, 8], 3); // true   ([1,2,3] [2,3,4] [6,7,8])
isNStraightHand([1, 2, 3, 4, 5], 4);             // false  (5 cards can't make groups of 4)
isNStraightHand([1, 1, 2, 2, 3, 3], 3);          // true   ([1,2,3] twice)
```

## L2 · O(n log n)

- Must run in **O(n log n)** time. The tests use 150,000 cards.
- The obvious first attempt is "sort, then repeatedly take the smallest card and remove the next `groupSize - 1` values from the array". With `indexOf` and `splice`, that's O(n²) and will time out.
- Hint for thinking (not required): the cost should not depend on how far apart the values are. Values can be up to 10^9 apart.

## L3 · Return the groups

```ts
export function formStraights(hand: number[], groupSize: number): number[][] | null;
```

- Return the groups themselves, or `null` if the hand can't be split.
- Each group is listed in increasing order, for example `[2, 3, 4]`.
- Groups are ordered by their first value, smallest first. Equal groups appear next to each other. (This is the order the greedy algorithm naturally produces, so the answer is unique.)
- Same validation as L1. An empty hand returns `[]`.

```ts
formStraights([1, 2, 3, 6, 2, 3, 4, 7, 8], 3); // [[1,2,3], [2,3,4], [6,7,8]]
formStraights([5, 4, 3, 5, 4, 3], 3);          // [[3,4,5], [3,4,5]]
formStraights([1, 2, 4], 3);                   // null
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
