# 089 · N-Queens: Solution and analysis

## Why interviewers ask this

- **It's the classic constraint-satisfaction problem.** You place one item at a time, check constraints, and undo when you hit a dead end. The same structure solves scheduling, timetabling, register allocation in compilers, and puzzle solvers (question 090, Sudoku).
- **It tests whether you can make the constraint check O(1).** A naive check scans the board for every placement. The expected answer keeps three sets: used columns, used `r + c` diagonals and used `r - c` diagonals. Spotting the diagonal formulas is the "aha" interviewers look for.
- **The bitmask follow-up separates strong candidates.** Representing the three sets as integers and finding free squares with `free & -free` is a well-known trick that shows comfort with low-level optimisation.

**At SDE-2 level, they expect you to:** write L1 with one queen per row and O(1) conflict checks in about 20 minutes, explain why the diagonals are `r + c` and `r - c`, and at least describe the bitmask version. L3 tests whether you can adapt the search to fixed constraints and an ordering requirement.

## The key idea

Put exactly one queen in each row, so rows never clash. For each row, try each column, and skip a square if its column or either diagonal is taken.

```
  c: 0 1 2 3          r + c ("/" diagonal)     r - c ("\" diagonal)
r0   . Q . .           0 1 2 3                  0 -1 -2 -3
r1   . . . Q           1 2 3 4                  1  0 -1 -2
r2   Q . . .           2 3 4 5                  2  1  0 -1
r3   . . Q .           3 4 5 6                  3  2  1  0
```

Every square on the same "/" diagonal has the same `r + c`. Every square on the same "\" diagonal has the same `r - c` (add `n` to keep it non-negative as an array index). So three boolean arrays answer "is this square attacked?" in O(1).

### The bitmask version (L2)

Process rows top to bottom with three integers:

- `cols`: bit `c` is set if column `c` has a queen.
- `left`: squares in this row attacked along a "/" or "\" diagonal from above, moving one bit per row in one direction.
- `right`: the same for the other diagonal direction.

```
free = full & ~(cols | left | right)     // squares we can use in this row
bit  = free & -free                      // lowest free square
recurse(cols | bit, (left | bit) << 1, (right | bit) >> 1)
```

Shifting `left` and `right` by one when moving to the next row slides each diagonal attack sideways by one column. That's exactly how diagonals behave.

## How to recognise this pattern

- **"Place items so that no two conflict"** with constraints between pairs: backtracking with constraint sets.
- **"Count the solutions"** with a small `n` (at most about 15): backtracking with bitmasks.
- **One item per row / slot is forced:** iterate over rows and choose a column, which removes one constraint for free.

Similar problems: Sudoku Solver (question 090), Graph Colouring, Word Search (086), and Matchsticks to Square.

## Approaches

**1. Brute force.** Try every way to put `n` queens on `n²` squares, `C(n², n)` boards. For `n = 8` that's about 4.4 billion. Hopeless.

**2. One queen per row, all permutations.** Columns must be distinct, so try all `n!` permutations and check diagonals. `n = 8` is 40,320 permutations, fine. `n = 12` is 479 million, too slow. (This is the brute-force reference in the test file.)

**3. Backtracking with O(1) checks (L1).** Reject a column as soon as it clashes, so whole subtrees are never explored. The real number of nodes is far smaller than `n!`.

```
place(r):
  if r == n: record board
  for c in 0..n-1:
    if col[c] or diag[r+c] or anti[r-c+n]: continue
    mark; place(r+1); unmark
```

**4. Bitmask backtracking (L2).** Same search tree, but each node costs a few integer operations and visits only free columns, instead of looping over all `n` columns and three arrays.

**How to talk through it:** "One queen per row removes row conflicts. I'll track columns and both diagonals in sets so each check is O(1). The search is still exponential, but pruning keeps it small. For counting, I'll switch to bitmasks so each step is a few CPU instructions."

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `solveNQueens` | One queen per row, three boolean arrays, render boards only at the leaves. |
| L2 | `totalNQueens` | Bitmasks for columns and diagonals, `free & -free` to iterate free squares. |
| L3 | `completeQueens` | Claim fixed queens' lines first (and detect conflicts), skip fixed rows, and stop at the first full board. Trying columns in increasing order makes it the smallest. |

### Why does the first L3 solution come out smallest?

Rows are filled from top to bottom, and in each free row the columns are tried from 0 upwards. A DFS that explores choices in sorted order reaches complete solutions in lexicographic order. So the first one found is the smallest. The test for an empty 8 × 8 board checks the well-known first solution `[0, 4, 7, 5, 2, 6, 1, 3]`.

### Why mark fixed queens before the search?

If you only checked fixed queens when you reach their row, the search could fill rows above them with choices that clash and only discover it much later. Marking their column and diagonals first prunes those choices immediately, and also catches two fixed queens attacking each other before any search.

## Solution

See [`solution/index.ts`](./solution/index.ts). The bitmask counter:

```ts
export function totalNQueens(n: number): number {
  assertSize(n);
  if (n > 30) throw new RangeError('n must be at most 30 for the bitmask version');
  const full = (1 << n) - 1;
  let count = 0;
  const go = (cols: number, left: number, right: number): void => {
    if (cols === full) { count++; return; }
    let free = full & ~(cols | left | right);
    while (free !== 0) {
      const bit = free & -free;          // lowest set bit
      free ^= bit;
      go(cols | bit, ((left | bit) << 1) & full, (right | bit) >>> 1);
    }
  };
  go(0, 0, 0);
  return count;
}
```

And the L3 fill loop:

```ts
const fill = (r: number): boolean => {
  if (r === n) return true;
  if (placed[r] !== -1) return fill(r + 1);          // fixed row: already claimed
  for (let c = 0; c < n; c++) {
    if (usedCol[c] || usedDiag[r + c] || usedAnti[r - c + n]) continue;
    usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = true;
    cols[r] = c;
    if (fill(r + 1)) return true;                     // first hit is the smallest
    usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = false;
  }
  cols[r] = -1;
  return false;
};
```

## Complexity

| Function | Time | Space |
| --- | --- | --- |
| `solveNQueens` | O(n!) as an upper bound on the search, plus O(n²) per board rendered | O(n) besides the output |
| `totalNQueens` | Same search tree, a few operations per node | O(n) recursion |
| `completeQueens` | Worst case exponential; usually far less because it stops at the first solution | O(n) |

There is no known closed form for the number of solutions, and the search is exponential. The pruning makes `n = 12` take milliseconds.

## Common mistakes

1. **Getting the diagonal index wrong.** `r - c` can be negative. Use `r - c + n` (or `r - c + n - 1`) as the array index.
2. **Not unmarking** all three sets when backtracking.
3. **Scanning the board to check conflicts**, which makes each check O(n) or O(n²).
4. **Building board strings at every step** instead of only at the leaves.
5. **In the bitmask version, forgetting `& full`** after the left shift. Bits beyond column `n - 1` then leak in and are treated as attacked or free squares that don't exist.
6. **Using `>>` instead of `>>>`** with large masks. `>>` keeps the sign bit, which matters near 31 bits.
7. **In L3, not checking fixed queens against each other**, or overwriting a fixed row during the search.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| n = 4 | The classic two solutions. |
| n = 1, 2, 3 | Edge cases, including sizes with no solution. |
| invalid n | `RangeError` for 0, negative, fractional. |
| n = 5 to 8 vs brute force | Compares every board with the permutation search in the test file. |
| 92 distinct valid boards for n = 8 | No duplicates, and every board is valid. |
| small counts and vs brute force | L2 correctness. |
| n = 10, 11, 12 under the limit | A permutation brute force is far too slow. |
| invalid n for L2 | Includes n = 31 (mask overflow). |
| first solution for 8 × 8 | Lexicographic order in L3. |
| fixed queens, conflicts, null | Mistake 7 and the "no completion" case. |
| invalid `placed` | Wrong length and out-of-range values. |
| random partial boards vs brute force | The expected answer is the first matching permutation in sorted order. |
| empty 20 × 20 board | Checks the search stops at the first solution and is fast enough. |

## How to test

```bash
cd practice/dsa
npm test -- 089
npx vitest 089                  # watch mode
npx vitest run 089 -t "L2"      # one level
npm run test:solution -- 089
```

## Follow-up questions to expect

- **"Use symmetry to halve the work."** Mirror solutions left-to-right come in pairs. Only try first-row columns in the left half, double the count, and handle the middle column separately for odd `n`. This roughly halves the running time.
- **"Find one solution for n = 1,000,000."** Backtracking won't do it. There are explicit constructions that place queens by a formula in O(n), and local search (min-conflicts: start with a random placement and repeatedly move the queen with the most conflicts) finds a solution in close to linear time for huge `n`.
- **"Parallelise the count."** Split by the first row's column (or the first two rows' columns) and count each subtree on a separate worker, then add the results. The subtrees are independent, so this scales almost perfectly.
- **"Some squares are blocked."** Add a per-row mask of blocked squares and remove those bits from `free`. Nothing else changes.
- **"Why is this called a constraint-satisfaction problem, and what would a real solver do?"** Variables are rows, values are columns, and constraints are pairwise. Real solvers add forward checking (stop as soon as some future row has no free square) and choose the most constrained variable first. Question 090 uses exactly that idea for Sudoku.
