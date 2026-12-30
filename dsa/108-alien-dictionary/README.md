# 108 · Alien Dictionary

**Topic:** topological sort (Kahn's algorithm, DFS) · **Asked at:** Google, Meta, Airbnb, Uber, Amazon

An alien language uses the letters `a` to `z`, but in an unknown order. You're given a list of words that is **already sorted** in that alien order. Work out an order of the letters that is consistent with it. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 108                 # your code
npm run test:solution -- 108    # the reference solution
```

---

## L1 · Find a valid order

```ts
export function alienOrder(words: string[]): string;

alienOrder(['wrt', 'wrf', 'er', 'ett', 'rftt']); // 'wertf'
alienOrder(['z', 'x', 'z']);                     // ''   (z < x and x < z: impossible)
alienOrder(['abc', 'ab']);                       // ''   (a word can't come before its own prefix)
```

- "Sorted" means dictionary order: compare two words letter by letter. The first position where they differ decides. If one word is a prefix of the other, the shorter one comes first.
- Return a string containing **every letter that appears in the words exactly once**, in an order under which the list is sorted.
- If several orders are valid, return **any** of them. The tests check your answer against the rules, not against one fixed string.
- Return `''` if no order works: either the rules form a cycle, or a word is directly followed by a strict prefix of itself (`'abc'` then `'ab'`).
- An empty list returns `''`. Words may repeat.
- **Errors:** throw a `RangeError` if a word contains anything other than lowercase `a` to `z`.

## L2 · Linear time

- Handle **100,000 words** quickly. Total time must be O(C), where C is the total number of characters in all words, plus a constant for the 26 letters.
- The key point: you only need to compare **neighbouring** words. Comparing every pair of words is O(N² · L) and won't finish. (It also adds no new information: if `w1 < w2` and `w2 < w3`, the rule from `w1` vs `w3` already follows.)
- Words can be very long (100,000 characters).

## L3 · The smallest order, and whether it's unique

```ts
export function alienOrderDetails(words: string[]): { order: string; unique: boolean };

alienOrderDetails(['wrt', 'wrf', 'er', 'ett', 'rftt']); // { order: 'wertf', unique: true }
alienOrderDetails(['ca', 'cd', 'b']);                   // { order: 'acbd', unique: false }
alienOrderDetails(['z', 'x', 'z']);                     // { order: '', unique: false }
```

- `order` is the valid order that comes first **in normal alphabetical order** (compare the strings as usual). In the second example the only rule is `c < b`, so `a` and `d` are free, and `'acbd'` is the smallest valid string.
- `unique` is `true` if exactly one valid order exists.
- If no order is valid, return `{ order: '', unique: false }`.
- An empty list returns `{ order: '', unique: true }` (the empty order is the one and only answer).

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
