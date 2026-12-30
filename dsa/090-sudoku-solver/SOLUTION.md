# 090 · Sudoku Solver: Solution and analysis

## Why interviewers ask this

- **It's a complete backtracking problem with real constraints.** You need a clean "choose, check, recurse, undo" loop and correct row, column and box checks. The box index `floor(r/3)*3 + floor(c/3)` trips many people up under pressure.
- **It shows whether you know how to make search fast.** A naive solver works on newspaper puzzles and then takes minutes on a puzzle designed against it. Interviewers ask "how would you speed it up?" and expect two ideas: O(1) candidate checks with bitmasks, and choosing the most constrained cell first.
- **It's the gateway to constraint solving in real systems.** The same ideas (constraint propagation, the most constrained variable first, backtracking) power SAT solvers, timetabling and rostering tools, package-version resolvers like the ones in npm and Cargo, and the "is this puzzle unique?" check every puzzle app runs before publishing.

**At SDE-2 level, they expect you to:** write a correct L1 in about 25 minutes, explain the complexity honestly ("exponential in the worst case, fast in practice"), and propose MRV and bitmasks when asked to speed it up. Counting solutions with a limit (L3) is a common follow-up and needs only a small change if your search is well structured.

## The key idea

Treat each empty cell as a variable with domain `{1..9}` minus the digits used in its row, column and box. Fill one cell, recurse, and undo when stuck.

The two upgrades for L2:

```
row mask   r = 0b000101001     digits used in the row
col mask   c = 0b010000100
box mask   b = 0b100000010
candidates = ~(r | c | b) & 0b111111111     → one AND, one OR, one NOT
```

```
MRV: before each guess, scan the empty cells and pick the one with the fewest candidates.

  cell A: {3, 7, 9}   cell B: {4}   cell C: {2, 8}
                          ▲
                   pick B: it's forced, no guess needed.
  If any cell has {} → this branch is dead, backtrack now.
```

MRV does two things at once. Forced cells (one candidate) get filled without branching, which is like the "only one digit fits here" logic people use by hand. And dead ends are noticed at the first empty cell with no candidates, instead of many levels deeper.

## How to recognise this pattern

- **Fill a grid or assignment so that every constraint holds**, with a small fixed size: backtracking over cells.
- **"Make it fast on hard instances"**: add constraint propagation and the most-constrained-variable heuristic.
- **Constraints are "each value at most once in a group"**: represent each group as a bitmask of used values.

Similar problems: N-Queens (question 089), Valid Sudoku (the checking part only), Word Search (086), Graph Colouring, and KenKen or Kakuro solvers.

## Approaches

**1. Brute force.** Try every digit in every empty cell, check the whole grid at the end. `9^(empty cells)`. Impossible.

**2. Row-major backtracking with checks (standard L1).** Go through cells in reading order. For each empty cell try `1..9`, check the row, column and box (27 cells), recurse. Correct, and fine for typical puzzles. On the anti-brute-force puzzle in the tests, where the first row is empty and its answer is `987654321`, it tries small digits first in the earliest cells and has to undo an enormous number of guesses.

```
solve(i):
  if i == 81: return true
  if cell i is filled: return solve(i+1)
  for d in 1..9:
    if fits(i, d): set; if solve(i+1): return true; unset
  return false
```

**3. Bitmasks + MRV (L2, the reference).** Candidate checks become O(1), and the search always branches on the tightest cell. Each step costs an O(81) scan, which is cheap next to the branching it saves.

**4. Beyond this:** full constraint propagation ("naked singles", "hidden singles": a digit that fits in only one cell of a row) and Knuth's **Dancing Links (DLX)** for exact cover. These solve every known puzzle in milliseconds. Mention them, but they're rarely expected in code.

**How to talk through it:** "I'll start with plain backtracking to get correctness. The worst case is exponential, so to make it fast I'll do two things: keep used-digit masks so checking a cell is O(1), and always branch on the cell with the fewest candidates, so forced moves cost nothing and contradictions show up early."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `solveSudoku` in place, `false` for invalid or unsolvable | Validate the shape, detect clashing givens while building the masks, solve on a private copy, and write back only on success. |
| L2 | Fast on adversarial puzzles | Bitmasks for rows, columns and boxes, plus MRV with an early exit on 0 or 1 candidates. |
| L3 | `countSolutions(board, limit = 2)` | The same search, with an `onSolution` callback that counts and says when to stop. |

### Why solve on a copy?

The rules say the board must be unchanged when the answer is `false`. If you write guesses straight into `board`, you must undo every one of them on every failure path, and one missed undo leaves junk in the caller's grid. Solving on a private `Uint8Array` and copying the result back only on success makes that guarantee trivial.

### Why one search function with a callback?

`solveSudoku` wants to stop at the first solution. `countSolutions` wants to keep going until it hits `limit`. Writing the search once with `onSolution: () => boolean` ("return true to stop") serves both without copying code, and it makes the uniqueness check a one-liner.

## Solution

See [`solution/index.ts`](./solution/index.ts). The search with MRV:

```ts
function search(s: State, onSolution: () => boolean): boolean {
  let best = -1, bestMask = 0, bestCount = 10;
  for (let i = 0; i < 81; i++) {
    if (s.grid[i] !== 0) continue;
    const r = (i / 9) | 0, c = i % 9;
    const mask = ALL & ~(s.rows[r]! | s.cols[c]! | s.boxes[boxOf(r, c)]!);
    const count = POPCOUNT[mask]!;
    if (count < bestCount) {
      best = i; bestMask = mask; bestCount = count;
      if (count <= 1) break;                       // forced or dead: stop scanning
    }
  }
  if (best === -1) return onSolution();            // grid is full
  if (bestCount === 0) return false;               // dead end
  const r = (best / 9) | 0, c = best % 9, b = boxOf(r, c);
  let mask = bestMask;
  while (mask !== 0) {
    const bit = mask & -mask; mask ^= bit;
    s.rows[r]! |= bit; s.cols[c]! |= bit; s.boxes[b]! |= bit;
    s.grid[best] = 32 - Math.clz32(bit);           // bit position + 1 = digit
    if (search(s, onSolution)) return true;
    s.rows[r]! &= ~bit; s.cols[c]! &= ~bit; s.boxes[b]! &= ~bit;
    s.grid[best] = 0;
  }
  return false;
}

export function countSolutions(board: string[][], limit = 2): number {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError('limit must be an integer >= 1');
  const s = parse(board);                          // null if givens clash
  if (!s) return 0;
  let count = 0;
  search(s, () => ++count >= limit);
  return count;
}
```

## Complexity

| Part | Time | Space |
| --- | --- | --- |
| Parse and validate | O(81) | O(81) |
| Search | Exponential in the number of empty cells in the worst case. Each node costs O(81) for the MRV scan. | O(81) recursion depth |
| `countSolutions` | Same, stopping after `limit` solutions | O(81) |

Sudoku on an `n² × n²` grid is NP-complete, so there's no polynomial algorithm to expect. For 9 × 9, MRV with bitmasks solves every puzzle in the tests in a few milliseconds.

## Common mistakes

1. **Wrong box index.** It's `Math.floor(r / 3) * 3 + Math.floor(c / 3)`, not `r / 3 + c / 3`.
2. **Not checking the givens.** A board with two 5s in a row is not solvable, but a solver that only checks the digits it places will happily "solve" it.
3. **Leaving guesses in the caller's board on failure.** The L1 rules say the board must be unchanged when returning `false`.
4. **Picking the MRV cell but not stopping when a cell has zero candidates.** You then branch on other cells and discover the contradiction much later.
5. **Forgetting to undo all three masks** (row, column and box) when backtracking.
6. **Counting all solutions without a limit.** An empty grid has about 6.67 × 10^21 solutions, so the count never finishes.
7. **Mutating the board in `countSolutions`.** Counting is a question, and it shouldn't change the input.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| classic puzzle | Validity, givens kept, and the known first row `534678912`. |
| already solved grid | Returns `true` without changing anything. |
| clashing givens | Mistake 2, and the board stays unchanged. |
| unsolvable but consistent givens | Two cells in row 0 can only be 2. Must return `false` and leave the board unchanged (mistake 3). |
| malformed boards | `RangeError` for wrong size and bad characters. |
| 40 random puzzles vs brute force | Some puzzles have a given changed, so they may be invalid, unsolvable or still solvable. The test file's row-major solver decides which. |
| anti-brute-force and Inkala puzzles | A naive row-major solver takes far longer than the limit on the first one. |
| empty board | MRV must not get lost when every cell has 9 candidates. |
| 50 random 55-blank puzzles | Overall speed. |
| count = 1 for proper puzzles | Uniqueness check. |
| limit behaviour on an empty board | Mistake 6, and the default limit of 2. |
| 0 for bad givens, board unchanged | Mistake 7. |
| bad limit and malformed board | Error handling. |
| random puzzles vs brute-force counter | Counts up to 50 must match exactly. |

## How to test

```bash
cd practice/dsa
npm test -- 090
npx vitest 090                  # watch mode
npx vitest run 090 -t "L2"      # one level
npm run test:solution -- 090
```

## Follow-up questions to expect

- **"How do you generate a puzzle with a unique solution?"** Fill a full grid (solve an empty board with a shuffled digit order), then remove givens one at a time in random order. After each removal, run `countSolutions(board, 2)`. If it returns 2, put the given back. This is exactly why L3 has a limit.
- **"How would you rate difficulty?"** Count how many guesses the solver needs, or better, which human techniques are required (naked singles, hidden singles, pairs, X-wing). Puzzle apps solve with human-style rules first and grade by the hardest rule used.
- **"Make it faster still."** Add hidden singles: if a digit fits in only one cell of a row, column or box, place it. Or model Sudoku as exact cover and use Knuth's Dancing Links. Both solve the hardest known 9 × 9 puzzles in well under a millisecond.
- **"Solve 16 × 16 or 25 × 25."** Generalise the masks to `n²` bits (25 bits still fits in a 32-bit integer), and the box size to `n`. The search grows much harder, and propagation becomes essential.
- **"Run it as a service that solves millions of puzzles a day."** Each solve is CPU-bound and small, so run it in a worker pool (Node worker threads or separate processes), cap the number of search nodes per request so a malicious puzzle can't use unlimited CPU, and cache results by a canonical form of the puzzle.
