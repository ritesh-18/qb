# 136 · Partition Labels

**Topic:** greedy, intervals · **Asked at:** Amazon, Google, Meta, Atlassian

Cut a string into as many pieces as possible so that **each character appears in only one piece**. Return the length of each piece, from left to right. Joined back together, the pieces must give the original string. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 136                  # your code
npm run test:solution -- 136     # the reference solution
```

**Input:** a string `s`. A "character" here means one UTF-16 code unit, which is what `s[i]` gives you. The tests use letters, digits, symbols and other characters from the Basic Multilingual Plane, so you don't need to think about emoji.
**Output:** an array of piece lengths that add up to `s.length`.
**Constraints:** `0 <= s.length <= 300,000`.

---

## L1 · Split the string

```ts
export function partitionLabels(s: string): number[];
```

- Return the sizes of the pieces, left to right, using the **largest possible number** of pieces.
- An empty string returns `[]`.

```ts
partitionLabels('ababcbacadefegdehijhklij'); // [9, 7, 8]  ("ababcbaca", "defegde", "hijhklij")
partitionLabels('eccbbbbdec');               // [10]
partitionLabels('abc');                      // [1, 1, 1]
```

## L2 · Linear time, any characters

- Must run in **O(n) time**, with extra space proportional to the number of **distinct** characters.
- Don't assume the string only has `a` to `z`. The tests use tens of thousands of distinct characters on strings of 150,000 or more. Approaches that rescan the string for each character (for example calling `lastIndexOf` once per position) are O(n²) and will time out.

## L3 · One pass over a stream

```ts
export function partitionLabelsStream(chars: Iterable<string>): number[];
```

- Same answer as L1, but the input is an iterable of single characters that you may only read **once, from left to right**. You can't look ahead to find where a character appears last, and you can't read the input a second time (the tests pass an iterable that throws if you try).
- Each item must be a string of length 1. Otherwise throw a `RangeError`.
- Must run in O(n) total time. Memory may grow with the number of distinct characters and pieces, but you must not keep a copy of the whole input.

```ts
function* gen() { yield* 'abac'; }
partitionLabelsStream(gen()); // [3, 1]
```

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
