# 103 · Word Ladder

**Topic:** graphs, breadth-first search (BFS) · **Asked at:** Amazon, Google, Meta, LinkedIn, Lyft

Turn one word into another by changing one letter at a time, where every word along the way must be in a dictionary. Find the shortest such chain. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 103                 # your code
npm run test:solution -- 103    # the reference solution
```

---

## L1 · Length of the shortest ladder

```ts
export function ladderLength(beginWord: string, endWord: string, wordList: string[]): number;

ladderLength('hit', 'cog', ['hot', 'dot', 'dog', 'lot', 'log', 'cog']);
// 5   (hit -> hot -> dot -> dog -> cog)
ladderLength('hit', 'cog', ['hot', 'dot', 'dog', 'lot', 'log']);
// 0   (cog is not in the dictionary)
ladderLength('a', 'c', ['a', 'b', 'c']);
// 2   (a -> c)
```

- A **step** changes exactly one letter, keeping the length the same. Every word after `beginWord` must be in `wordList`. `beginWord` itself doesn't need to be.
- Return the number of **words** in the shortest ladder, counting both ends. Return `0` if there is no ladder.
- Rules for the edges:
  - `beginWord === endWord` returns `1`, whatever the list contains.
  - `endWord` not in `wordList` returns `0`.
  - Words whose length differs from `beginWord` are ignored. If `endWord` has a different length, return `0`.
  - `wordList` may contain duplicates. Treat it as a set.
- Words are lowercase `a` to `z`.

## L2 · A large dictionary

- Handle **50,000 words of length 6** quickly (the test uses well under the 1.5 s limit for a good solution). Comparing every pair of words is about 1.25 billion comparisons and won't finish in time.
- Find neighbours without pairwise comparison. Two standard options:
  - for each position, try all 26 replacement letters and look the result up in a `Set`, or
  - group words by **wildcard patterns** (`hot` belongs to `*ot`, `h*t`, `ho*`). Words in the same group are neighbours.
- A dictionary full of words of other lengths must not slow you down or change the answer.

## L3 · Every shortest ladder

```ts
export function findLadders(beginWord: string, endWord: string, wordList: string[]): string[][];

findLadders('hit', 'cog', ['hot', 'dot', 'dog', 'lot', 'log', 'cog']);
// [ ['hit', 'hot', 'dot', 'dog', 'cog'],
//   ['hit', 'hot', 'lot', 'log', 'cog'] ]
```

- Return **all** ladders of the shortest length, each as a list of words from `beginWord` to `endWord`.
- Sort the ladders lexicographically, comparing word by word (the first word that differs decides).
- No ladder returns `[]`. `beginWord === endWord` returns `[[beginWord]]`.
- The same rules as L1 apply for lengths, duplicates and a missing `endWord`.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
