# 086 · Word Search: Solution and analysis

## Why interviewers ask this

- **It is the textbook "choose, explore, un-choose" problem on a grid.** You mark a cell as used, recurse into its neighbours, and unmark it on the way back. Forgetting the unmark step, or unmarking in the wrong place, is the most common bug, and interviewers watch for it.
- **It tests whether you can reason about exponential search.** The worst case is roughly `cells × 3^(word length)`, because each step has at most three new directions (the fourth is where you came from). A good candidate says this out loud and then explains which pruning makes the real cases fast.
- **It shows up in real tools.** Boggle and crossword solvers, "find this pattern in a grid" checks in puzzle games, and path search in maze-like level editors all use the same DFS.

**At SDE-2 level, they expect you to:** write a clean, bug-free DFS in 15 to 20 minutes, state the complexity correctly, and suggest at least one pruning step (the letter-count check) without being prompted. Strong candidates also mention the "start from the rarer end" trick and know that Word Search II (many words, question 142) needs a trie.

## The key idea

Treat each cell as a possible starting point. From a cell, the search is a DFS over "how many letters of the word have I matched so far".

```
word = "SEE"

 A B C E        start at (1,3) 'S'
 S F C S  ──►   (1,3) S ─► up (0,3) E ─► no unused neighbour is 'E' ✗ (backtrack)
 A D E E                ─► down (2,3) E ─► left (2,2) E ✓  found
```

At each step:

1. If the cell is out of bounds, already used, or the wrong letter, this branch fails.
2. If it matched the last letter, you're done.
3. Otherwise mark it used, try the four neighbours, then **unmark it** before returning.

The unmark is what makes this backtracking: the same cell may be needed by a different path later.

## How to recognise this pattern

- The problem asks whether a **sequence** can be built from choices where **each choice limits later choices** (here, a used cell can't be reused).
- The input is small (a grid of at most a few hundred cells), which is a hint that an exponential search with pruning is expected.
- The phrase "each cell may be used only once" or "without revisiting" means you need a visited set that you undo on the way back.

Other problems with the same shape: Word Search II (question 142, with a trie), N-Queens (089), Sudoku Solver (090), Path with Maximum Gold, and Unique Paths III.

## Approaches

**1. Brute force: generate every simple path.** Enumerate every path of length `L` from every cell and compare it with the word. This explores paths that went wrong at the first letter. Time `O(cells × 4^L)`.

**2. DFS with early mismatch (standard answer).** Stop a branch the moment a letter doesn't match. Same worst case, `O(cells × 3^L)`, but on normal boards almost every branch dies after one or two letters.

```
for each cell: if dfs(cell, 0) return true
dfs(cell, i):
  if out of bounds / used / board[cell] != word[i]: return false
  if i == L-1: return true
  mark cell; for each neighbour: if dfs(nb, i+1) return true
  unmark cell; return false
```

**3. DFS with pruning (L2).** Two cheap checks before the DFS remove the adversarial cases:

- Count letters on the board. If the word needs more of any letter than the board has, the answer is `false` in `O(cells + L)`.
- If the last letter is rarer than the first, search for the reversed word. On a board of all `a` with one `b` in the corner, searching `aaaa…ab` forwards starts from 143 cells and explores a huge number of `a` paths before discovering they can't end at `b`. Searching `baaa…a` starts from one cell and succeeds almost immediately.

**How to talk through it:** "The plain DFS is correct, and its worst case is exponential. I can't change the worst case in general, since this is NP-hard-flavoured path search, but I can kill the cases that blow up in practice: impossible letter counts, and long runs of a common letter before a rare one."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `exist` | DFS from every cell, with a visited array that is unmarked on backtrack. |
| L2 | Same function, fast on adversarial input | Letter-count check plus searching from the rarer end of the word. |
| L3 | `findPath` returns the cells | Keep a path stack that is pushed and popped together with the visited mark. A fixed neighbour order gives the lexicographically smallest path. |

### Why a `Uint8Array` instead of mutating the board?

Many solutions write `board[r][c] = '#'` to mark a cell, then restore it. That saves memory, but it mutates the caller's input, which surprises callers and breaks if the function throws halfway through. A separate `Uint8Array` of `rows × cols` is cheap and keeps the input untouched. Mention both options in an interview.

### Why the first path is the smallest in L3

A DFS that tries choices in sorted order visits complete paths in lexicographic order. The start cells are tried in row-major order and the neighbours in the order up `(r-1,c)`, left `(r,c-1)`, right `(r,c+1)`, down `(r+1,c)`, which is sorted by row then column. So the first successful path is the smallest one. Reversing the word would break this, which is why `findPath` skips the reversal trick.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
const DIRS = [[-1, 0], [0, -1], [0, 1], [1, 0]] as const; // sorted: up, left, right, down

export function exist(board: string[][], word: string): boolean {
  if (word.length === 0) return true;
  const counts = letterCounts(board.flat());
  if (!boardCanSpell(board, word, counts)) return false;      // L2 check 1
  const first = counts.get(word[0]!) ?? 0;
  const last = counts.get(word[word.length - 1]!) ?? 0;
  const w = last < first ? [...word].reverse().join('') : word; // L2 check 2
  return search(board, w, null);
}

const dfs = (r: number, c: number, i: number): boolean => {
  if (board[r]![c] !== word[i]) return false;
  path?.push([r, c]);
  if (i === word.length - 1) return true;
  visited[r * cols + c] = 1;
  for (const [dr, dc] of DIRS) {
    const nr = r + dr, nc = c + dc;
    if (nr < 0 || nc < 0 || nr >= rows || nc >= cols || visited[nr * cols + nc]) continue;
    if (dfs(nr, nc, i + 1)) return true;
  }
  visited[r * cols + c] = 0; // backtrack
  path?.pop();
  return false;
};
```

## Complexity

| Part | Time | Space |
| --- | --- | --- |
| Letter-count check | O(R·C + L) | O(alphabet) |
| DFS (worst case) | O(R·C · 3^L) | O(R·C) visited plus O(L) recursion depth |
| `findPath` | same as the DFS | plus O(L) for the path |

`R` and `C` are the board dimensions and `L` is the word length. The `3^L` comes from the fact that after the first step you never go back to the cell you came from.

## Common mistakes

1. **Not unmarking the cell on backtrack.** The search then wrongly fails on later paths that need that cell.
2. **Marking the cell before checking the letter**, then returning early without unmarking. Keep "check, mark, recurse, unmark" in that order.
3. **Allowing reuse.** Forgetting the visited check finds `ABCB` on the classic board.
4. **Diagonal moves.** The problem allows only four directions.
5. **Mutating the board with `'#'` and not restoring it on every exit path**, including the early `return true`. If you use this trick, the caller's board can be left corrupted.
6. **Missing the empty-word and empty-board cases.** `board[0].length` on `[]` throws.
7. **Applying the reversal trick in `findPath`.** It returns a path in the wrong order, or a path that isn't the smallest.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic examples | The basic behaviour, including `ABCB` which needs a reused cell. |
| does not reuse a cell | `aa` on a single cell must fail (mistake 3). |
| empty word and empty board | Edge cases (mistake 6). |
| no diagonal moves | Mistake 4. |
| 400 random boards vs brute force | Catches backtracking bugs (mistakes 1, 2 and 5) that hand-written cases miss. |
| missing letter, too few of a letter, too long | A plain DFS on these 12 × 12 all-`a` boards takes far too long. Only the letter-count check is fast. |
| rarer end | `aaa…ab` with one `b` in the corner. Only the reversal trick is fast. |
| reversed words vs brute force | Proves the reversal doesn't change the answer. |
| L3 path tests | Exact path for the classic board, the smallest path among several, and validity checks on random boards. |

## How to test

```bash
cd practice/dsa
npm test -- 086
npx vitest 086                  # watch mode
npx vitest run 086 -t "L2"      # one level
npm run test:solution -- 086
```

## Follow-up questions to expect

- **"Now search for 10,000 words at once."** Build a trie of the words and run one DFS per start cell that walks the trie alongside the grid. Each cell is explored once per trie prefix rather than once per word. Remove found words from the trie so the search doesn't repeat. That is Word Search II, question 142.
- **"What is the worst case, and can you beat it?"** `O(R·C·3^L)`. Deciding whether a long simple path exists in a grid graph is NP-hard in general, so there is no polynomial algorithm to expect. The practical answer is pruning: letter counts, rarer end first, and memoising impossible `(cell, index)` pairs only when the visited set doesn't matter (it usually does, so that memo is unsafe here).
- **"The board is huge, say 10,000 × 10,000, and the word is short."** The DFS cost is dominated by the start cells. Index the board by letter (a map from letter to list of positions) and only start from positions of the rarer end letter. Split the board into tiles and search tiles in parallel, with an overlap of `L - 1` cells so paths across tile borders aren't missed.
- **"Allow diagonal moves, or allow reusing cells."** Diagonals change `DIRS` to eight entries and the branching factor to 7. Allowing reuse removes the visited set, and then the state is just `(cell, index)`, so memoised DP gives `O(R·C·L)`, which is polynomial.
- **"Why recursion? Could the stack overflow?"** Depth is at most `L`, about 150 here, which is safe. For very long words you would use an explicit stack of `(cell, next direction to try)` frames.
