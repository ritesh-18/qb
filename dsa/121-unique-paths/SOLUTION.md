# 121 · Unique Paths: Solution and analysis

## Why interviewers ask this

- **It's the gentlest 2-D DP question.** The recurrence is one line, so the interviewer can watch how you *find* a recurrence instead of whether you remember one. It's often the first question in a DP round, used to calibrate how fast the rest of the round can go.
- **It has a natural ladder of follow-ups.** Obstacles, then costs (minimum path sum), then "print the path", then "now only O(n) memory". Each one tests a different DP skill: base cases, choosing min instead of sum, reconstruction, and rolling arrays.
- **It shows up in real systems in disguise.** Counting monotone lattice paths is the same computation as aligning two sequences (see 122 and 129), routing on a grid with one-way moves, and computing probabilities in simple random walks.

**At SDE-2 level, they expect you to:** write L1 in a few minutes, explain why the recurrence is correct, reduce memory to one row without being asked twice, handle blocked starts and empty grids, and mention the closed form `C(m+n-2, m-1)`. Reconstructing a path (L3) without storing the whole table of choices is the part that separates strong answers.

## The key idea

Every route into cell `(r, c)` arrives either from the cell above or from the cell to the left. Those two groups of routes never overlap, so:

```text
ways(r, c) = ways(r-1, c) + ways(r, c-1)
ways(0, c) = ways(r, 0) = 1        (only one way along an edge)
```

For a 3 x 4 grid:

```text
 1  1  1  1
 1  2  3  4
 1  3  6 10     ← answer: 10
```

When you fill the table row by row, a cell only reads the row above and the cell to its left. So one array of length `n` is enough: `row[c] += row[c-1]`. Before the update `row[c]` still holds the value from the row above; `row[c-1]` already holds this row's value.

## How to recognise this pattern

- "Move only right or down" (or any moves that never go back), on a grid, and you need a **count**, **minimum** or **maximum** over routes.
- The answer for a cell depends on a fixed, small set of neighbours that were already computed. That ordering is what makes DP possible. If moves could go in all four directions you would need BFS or Dijkstra instead.
- Other problems with the same shape: **Minimum Path Sum**, **Dungeon Game** (fill from the bottom-right), **Maximal Square**, **Triangle** (bottom-up), and the string DPs in 122, 126 and 129, which are grid DPs where the grid is "prefix of A x prefix of B".

## Approaches

**1. Brute force recursion.** Try both moves from every cell.

```text
count(r, c) = (r, c) is the target ? 1 : count(r+1, c) + count(r, c+1)
```

Time O(2^(m+n)), because the same cells are recomputed again and again. Space O(m+n) for the recursion.

**2. Memoised recursion (top-down DP).** Cache `count(r, c)`. Each cell is computed once: O(m·n) time and O(m·n) space. Good to say out loud because it shows *why* DP works: overlapping subproblems.

**3. Bottom-up with one row (optimal for the general grid).** O(m·n) time, O(n) space.

```text
row = [1] * n
for r in 1..m-1: for c in 1..n-1: row[c] += row[c-1]
```

**4. Combinatorics (empty grid only).** A route is a sequence of `m-1` D's and `n-1` R's, so the count is `C(m+n-2, m-1)`. O(min(m, n)) time with care for overflow. It stops working as soon as obstacles appear, which is why interviewers usually want the DP.

**How to talk through it:** start with "each route enters from above or from the left", write the recursion, point out the repeated work, add memoisation, then flip it into a bottom-up loop and shrink the table to one row. Mention the binomial formula at the end as a bonus.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Count routes in an empty grid | One rolling row, `row[c] += row[c-1]`. Validate `m` and `n`. |
| L2 | Obstacles, modulo `1e9+7`, O(n) memory | A blocked cell resets `dp[c] = 0`. Start with `dp[0] = 1` and let the loop handle a blocked start. Take `% MOD` after every addition. |
| L3 | Minimum cost and the path | Fill a cost table **from the bottom-right**, then walk forward from `(0, 0)` choosing D whenever it is still optimal. That gives the lexicographically smallest optimal path for free. |

### Why the obstacle version needs no special first row

If you write a separate loop for the first row, the classic bug is setting every cell of row 0 to 1, even the cells *after* an obstacle. Using the same update everywhere (`dp[c] = blocked ? 0 : dp[c] + dp[c-1]`, with `dp[0]` starting at 1 and only "inheriting" from the row above) handles row 0, column 0 and a blocked start with no extra code.

### Why fill the L3 table backwards

If `cost[r][c]` means "cheapest sum **from** here to the end", then from any cell you can decide the next move by looking one step ahead: go down if `cost[down] <= cost[right]`. Because `'D' < 'R'`, choosing D on ties gives the lexicographically smallest of all optimal paths, and the walk is O(m+n). With a forward table ("cheapest sum *to* here") you'd have to walk backwards from the end, and tie-breaking for the smallest string from the *start* becomes awkward.

### Why `% MOD` after every addition

Path counts grow like `C(2n, n)`, which passes `2^53` (the largest integer a JavaScript `number` holds exactly) at around a 30 x 30 grid. Once a sum loses precision, taking `% MOD` later gives a wrong answer. Two values below `MOD` add to less than `2^31`, so reducing after every addition keeps everything exact.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function uniquePathsWithObstacles(grid: number[][]): number {
  const m = grid.length;
  if (m === 0) return 0;
  const n = grid[0]!.length;
  if (n === 0) return 0;
  const dp = new Array<number>(n).fill(0);
  dp[0] = 1;
  for (let r = 0; r < m; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r]![c] === 1) dp[c] = 0;
      else if (c > 0) dp[c] = (dp[c]! + dp[c - 1]!) % MOD;
    }
  }
  return dp[n - 1]!;
}

// L3: walk forward over a cost table that was filled backwards
while (r !== m - 1 || c !== n - 1) {
  const canDown = r + 1 < m;
  const canRight = c + 1 < n;
  if (canDown && (!canRight || cost[(r + 1) * n + c]! <= cost[r * n + c + 1]!)) { moves.push('D'); r++; }
  else { moves.push('R'); c++; }
}
```

## Complexity

| Function | Time | Extra space |
| --- | --- | --- |
| `uniquePaths` | O(m·n) | O(n) |
| `uniquePathsWithObstacles` | O(m·n) | O(n) |
| `minPathSum` | O(m·n) + O(m+n) walk | O(m·n) for the cost table |

L3 keeps the full table because reconstruction needs it. You *can* reconstruct in O(n) space with Hirschberg-style divide and conquer (see 122), but nobody expects that for this question.

## Common mistakes

1. **Filling the whole first row with 1 when there are obstacles.** Cells to the right of an obstacle in row 0 are unreachable.
2. **Forgetting a blocked start or end.** Both must return 0.
3. **Taking the modulus only at the end.** By then the numbers have already lost precision.
4. **Off-by-one in path length.** A 1 x 1 grid has an empty path, not one move.
5. **Greedy instead of DP for L3.** Always stepping to the cheaper neighbour is wrong. In `[[1,1,9],[5,9,9],[1,1,1]]` greedy takes the cheap 1 on the right first and ends up paying 13; going down first costs 9.
6. **Using `<` instead of `<=` in the tie-break,** which returns a valid optimal path but not the lexicographically smallest one.
7. **Swapping rows and columns** when reading `m` and `n`. The answer for an empty grid is symmetric, so tests with obstacles are what catch it.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| textbook cases, single row and column | The base cases of the recurrence. |
| random sizes vs brute force, symmetry | The recurrence is right everywhere, not only on memorised examples. |
| `uniquePaths(17, 18)` | The largest answer allowed by the constraint, near `1.2 * 10^9`. |
| invalid sizes | `RangeError`, not a silent 0. |
| blocked start / end / empty grid | Edge cases from mistake 2. |
| wall in the first row | Catches mistake 1. |
| random obstacle grids vs brute force | General correctness of L2. |
| 1000 x 1000 vs `C(1998, 999) mod p` | Checks both speed and that the modulus is applied at every step (mistake 3). A brute-force walk would never finish. |
| tie-break, negatives, brute force for L3 | Mistakes 5 and 6; negative costs are legal because the walk has no cycles. |

## How to test

```bash
cd practice/dsa
npm test -- 121
npx vitest 121                  # watch mode
npx vitest run 121 -t "L2"      # one level
npm run test:solution -- 121
```

## Follow-up questions to expect

- **"Can you do L1 in O(1) space?"** Yes, with the formula `C(m+n-2, min(m,n)-1)`, computed as a running product `res = res * (k + i) / i`. Each intermediate value is itself a binomial coefficient, so the division is exact, but it can still overflow for large grids; use `BigInt` if exactness matters.
- **"The robot can also move diagonally."** Add a third term: `ways(r-1, c-1)`. The one-row trick still works if you keep the old `row[c-1]` in a temporary before overwriting it.
- **"Four-directional moves, shortest route?"** Then cells can be revisited, the dependency order is lost, and DP no longer applies. Use BFS (unit costs) or Dijkstra (weighted costs).
- **"The grid is 10^5 x 10^5 but has only 100 obstacles."** Don't touch every cell. Sort obstacles and use inclusion–exclusion: `paths(start → target)` minus routes through each obstacle, where `f(i)` = routes to obstacle `i` that avoid earlier obstacles. With factorials precomputed mod p, that's O(k^2) for k obstacles.
- **"How would you return all minimum paths?"** Keep the backward cost table and do a DFS that only follows moves where the neighbour's cost equals `cost[here] - grid[here]`. Warn that there can be exponentially many.
