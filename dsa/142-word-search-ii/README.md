# 142 · Word Search II

**Topic:** trie + backtracking · **Asked at:** Amazon, Google, Microsoft, Uber, Airbnb

You get a grid of letters and a list of words. Find every word that can be spelled by a path of cells, moving up, down, left or right, without using the same cell twice in one word. The trick is to search for **all words at once** instead of one at a time. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 142                  # your code
npm run test:solution -- 142     # the reference solution
```

**Input:** `board: string[][]`, where each cell is a one-character string, and `words: string[]`. The board may be empty (`[]`). Words may repeat in the list.

**Output:** the words found, each once, sorted with JavaScript's default `sort()`.

**Constraints:** the board is up to about 12 × 12, the word list up to a few thousand words of up to about 15 characters. Your function may change the board while it runs (marking visited cells is the usual trick), but it **must leave the board exactly as it found it** when it returns.

---

## L1 · Find every word on the board

```ts
const board = [
  ['o', 'a', 'a', 'n'],
  ['e', 't', 'a', 'e'],
  ['i', 'h', 'k', 'r'],
  ['i', 'f', 'l', 'v'],
];
findWords(board, ['oath', 'pea', 'eat', 'rain']); // ['eat', 'oath']
```

```ts
export function findWords(board: string[][], words: string[]): string[];
```

- Adjacent means sharing an edge (4 directions). Diagonals don't count.
- One cell can't be used twice **in the same word**. Different words may share cells.
- Each word appears at most once in the output, even if it's listed twice or can be spelled in several ways.
- Empty strings in `words` are ignored.

Example 2: board `[['a','b'],['c','d']]`, words `['abcb', 'abdc']` gives `['abdc']`. `abcb` would need to reuse `b`.

## L2 · Search for all words in one pass

Same function, but it must be fast on the worst case: a 6 × 6 board of only `'a'`, with 350 words of the form `'a' * k + x` (k up to 14, x any letter from `b` to `z`). None of those words exist on the board, but every path of `a`s looks promising.

- Searching for each word separately repeats the same exploration 350 times, which takes several seconds.
- Build a trie of the words and run **one** DFS from each cell, following the trie. Paths that share a prefix are explored once for all words.
- Prune: once a word is found, remove it from the trie, and delete trie leaves that can't lead to any more words.
- The test limit is 1.5 seconds; a good solution needs well under a tenth of that.

## L3 · Show where each word is

```ts
export type Cell = [row: number, col: number];
export function findWordsWithPaths(board: string[][], words: string[]): Map<string, Cell[]>;
```

- Returns a map from each found word to **one** path that spells it: the list of `[row, col]` cells, in order.
- Words that aren't on the board are absent from the map.
- Each path must be a separate array (not a shared buffer that you keep mutating).
- If a word can be spelled in more than one way, any valid path is accepted. The tests check that consecutive cells are adjacent, no cell repeats, and the letters match.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
