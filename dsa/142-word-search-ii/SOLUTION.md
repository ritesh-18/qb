# 142 · Word Search II: Solution and analysis

## Why interviewers ask this

- **It combines two patterns**: backtracking on a grid (Word Search I) and a trie (question 141). Many candidates can do each one alone; this question checks whether you see why they belong together.
- **It's a lesson in sharing work.** The naive answer is "run Word Search I for each word". The interviewer wants to hear *why* that's wasteful (every word starting with `oa` re-explores the same paths) and how a trie fixes it.
- **It tests careful backtracking code**: marking cells visited, restoring them, collecting results without duplicates, and pruning.
- **Real-world grounding:** word games like Boggle and Scrabble solvers do exactly this. The same idea (walk a structure once while following a trie of many patterns) is behind multi-pattern matchers such as Aho-Corasick, used in tools like `grep -F` with many patterns and in intrusion detection systems.

**At SDE-2 level, they expect you to:** start from the per-word approach, explain its cost, move to the trie version, and code it with pruning in about 30 minutes. Hard problem on LeetCode, but a common SDE-2 onsite question.

## How to recognise this pattern

- "Find **all** of these words / patterns" in a grid, a tree, or a long string.
- Many queries that share prefixes.
- The single-word version is a known backtracking problem, and the twist is "now do it for a whole dictionary".

Other problems that use it: **Boggle solver**, **Concatenated Words**, **Stream of Characters** (a trie of reversed words), **Palindrome Pairs**.

## The key idea

Put the words in a trie. Then run DFS from each cell, but carry a trie node instead of an index into one word. At each step, you only continue if the current letter is a child of the current trie node. One walk checks every word at once.

```
words: oath, oat, eat         trie:      (root)
                                         /    \
board:  o a a n                         o      e
        e t a e                         |      |
        i h k r                         a      a
        i f l v                         |      |
                                        t*     t*   (* = word ends: "oat", "eat")
                                        |
                                        h*          ("oath")

DFS from (0,0) 'o' → (0,1) 'a' → (1,1) 't'  finds "oat"
                                → (2,1) 'h'  finds "oath"
One walk, two words. A per-word search would walk o→a→t twice.
```

Two pruning tricks make it fast in practice:

1. **Remove found words.** Set `node.word = null` once reported, so the same word isn't found twice and duplicates need no `Set`.
2. **Remove dead leaves.** After exploring from a node, if it has no children and no word, delete it from its parent. Later searches stop earlier.

## Approaches

**1. Brute force: Word Search I for each word.** For each word, try every starting cell and DFS.

```
for word in words:
  for each cell: if dfs(cell, word, 0): add word
```

Time: O(W · R · C · 3^L), where W = number of words, R × C = board size, L = word length (each step has at most 3 new directions). The problem is the factor W: words with the same prefix redo the same work.

**2. Better: brute force plus a prefix filter.** Put all prefixes in a hash set and stop a DFS early when the current string isn't a prefix of any word. This shares nothing between words, and building strings on each step costs O(L).

**3. Optimal: one DFS per cell, guided by a trie.** O(R · C · 3^L) in the worst case, with no factor of W, plus O(total word characters) to build the trie. Pruning removes most branches in practice.

**How to talk through it in an interview:** "Per-word search costs W times the single-word cost. The words share prefixes, so the search for `oath` and `oat` repeats the same steps. If I walk the board once while walking a trie of all words, each path is explored once no matter how many words share it. Then I'll prune found words and dead leaves."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Find all words | Trie with the full word stored on its end node, so no string building in the DFS. Mark visited cells in place with `'#'`, restore on the way back. |
| L2 | Worst-case speed | One DFS per cell over the trie. Remove found words and dead leaves. Stop early if the trie becomes empty. |
| L3 | Return a path per word | Keep a `path` stack during the DFS. Push on entry, pop on exit, and **copy** it when you find a word. |

### Why mark cells in place instead of a `visited` set?

Writing `'#'` into the cell and restoring it afterwards avoids allocating a set or matrix and avoids hashing coordinates. It's the standard trick. The cost is that the function mutates its input while running, so you must restore every cell, even on early returns. The tests check that the board is unchanged at the end.

### Why store the word on the trie node?

If each end node holds the whole word, the DFS never builds strings character by character. When you reach a node with `word !== null`, you already have the answer.

### Why copy the path in L3?

The DFS reuses one `path` array, pushing and popping. If you store that array itself in the result map, every entry ends up pointing at the same (eventually empty) array. Copy it at the moment you find the word.

## Solution

See [`solution/index.ts`](./solution/index.ts). The core DFS:

```ts
const dfs = (r: number, c: number, parent: Node): void => {
  const ch = board[r]![c]!;
  const node = parent.children.get(ch);
  if (!node) return;
  path.push([r, c]);
  if (node.word !== null) {
    onFound(node.word, path.map(([a, b]) => [a, b] as Cell));
    node.word = null;                       // report each word once
  }
  board[r]![c] = '#';                       // mark visited
  for (const [dr, dc] of DIRS) {
    const nr = r + dr, nc = c + dc;
    if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && board[nr]![nc] !== '#') dfs(nr, nc, node);
  }
  board[r]![c] = ch;                        // restore
  path.pop();
  if (node.children.size === 0 && node.word === null) parent.children.delete(ch); // prune dead leaf
};
```

`findWords` and `findWordsWithPaths` share this search and differ only in what `onFound` does.

## Complexity

R × C = board size, L = longest word, S = total characters in all words.

| Part | Time | Space |
| --- | --- | --- |
| Build trie | O(S) | O(S) |
| Search | O(R · C · 4 · 3^(L−1)) worst case | O(L) recursion depth, plus the path in L3 |
| Sort output | O(F log F · L) for F found words | O(F · L) |

The worst case is rare because of pruning, but the all-`a` board in the L2 test is close to it: every path is valid until the last letter.

## Common mistakes

1. **Running Word Search I per word.** Correct, but it repeats the same exploration for every shared prefix and times out on the L2 test.
2. **Forgetting to restore the cell** after the DFS, especially on an early `return`. Later searches then see `'#'` where a letter should be.
3. **Adding a word every time it's found**, giving duplicates. Clear `node.word` after reporting, or use a set.
4. **Stopping the DFS when a word is found.** `ab` and `abc` can both be on the same path; keep going after reporting.
5. **Checking bounds after reading the cell**, which crashes or reads `undefined` at the edges.
6. **Storing the shared path array** in L3 instead of a copy.
7. **Pruning the wrong node**: deleting a child that still has children or a word deletes other words from the trie.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic example | Basic correctness. |
| does not reuse a cell | The visited marking works within one word. |
| each word once, sorted | Duplicates in the input and many spellings (mistake 3). |
| single cell, empty board, empty list | Edge cases and bounds (mistake 5). |
| leaves the board unchanged | Restoring cells (mistake 2). |
| random boards vs brute force | 60 random boards checked against a per-word search written in the test. |
| worst-case all-`a` board | 350 words with long shared prefixes. A per-word search takes several seconds; the trie walk takes milliseconds (mistake 1). |
| long snaking word | Deep recursion and a word using every cell. |
| many words on a 12 × 12 board | Scale and correctness together. |
| prefix word also reported | Keep searching after a match (mistake 4). |
| valid path for every word | L3 paths: adjacency, no repeats, letters match. |
| paths are independent copies | Mistake 6. |
| missing words absent | The map only holds found words. |
| random boards with paths | Paths stay valid across many random cases. |

## How to test

```bash
cd practice/dsa
npm test -- 142
npx vitest 142                  # watch mode
npx vitest run 142 -t "L2"      # one level
npm run test:solution -- 142
```

## Follow-up questions to expect

- **"What if the word list is huge (a million words) but the board is small?"** The trie still works, but building it dominates. Since the board has at most R × C letters and paths of length at most R × C, first drop words that use letters not on the board, or that need a letter more times than it appears. That filter is cheap and often removes most of the list.
- **"What if the board is huge and the word list is small?"** Then the per-cell DFS is the cost. Index the board by letter (where does each first letter occur?) and only start from those cells. Prune aggressively with letter counts.
- **"Allow diagonal moves (Boggle rules)."** Add the four diagonal directions to `DIRS`. Branching goes from 3 to 7, so pruning matters even more.
- **"Can you parallelise it?"** Starting cells are independent if each worker has its own copy of the board and its own trie (pruning mutates the trie). Split the starting cells across workers and merge the result sets.
- **"Could you avoid recursion?"** Yes, with an explicit stack of (cell, trie node, next direction to try) frames. It's useful in languages with small stack limits, though depth here is bounded by the longest word.
