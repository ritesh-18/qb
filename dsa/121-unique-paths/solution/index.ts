export const MOD = 1_000_000_007;

// L1
export function uniquePaths(m: number, n: number): number {
  if (!Number.isInteger(m) || !Number.isInteger(n) || m < 1 || n < 1) {
    throw new RangeError('m and n must be positive integers');
  }
  // row[c] = number of ways to reach cell (r, c). The first row and column are all 1.
  const row = new Array<number>(n).fill(1);
  for (let r = 1; r < m; r++) {
    for (let c = 1; c < n; c++) row[c] = row[c]! + row[c - 1]!;
  }
  return row[n - 1]!;
}

// L2
export function uniquePathsWithObstacles(grid: number[][]): number {
  const m = grid.length;
  if (m === 0) return 0;
  const n = grid[0]!.length;
  if (n === 0) return 0;

  const dp = new Array<number>(n).fill(0);
  dp[0] = 1; // cleared below if the start itself is blocked
  for (let r = 0; r < m; r++) {
    const rowCells = grid[r]!;
    for (let c = 0; c < n; c++) {
      if (rowCells[c] === 1) dp[c] = 0;
      else if (c > 0) dp[c] = (dp[c]! + dp[c - 1]!) % MOD;
    }
  }
  return dp[n - 1]!;
}

// L3
export function minPathSum(grid: number[][]): { sum: number; path: string } {
  const m = grid.length;
  const n = m === 0 ? 0 : grid[0]!.length;
  if (m === 0 || n === 0) throw new RangeError('grid must be non-empty');

  // cost[r*n+c] = cheapest sum from (r, c) to the bottom-right corner, including (r, c).
  // Filling it backwards lets us walk forwards greedily and still get the
  // lexicographically smallest path among all optimal ones.
  const cost = new Float64Array(m * n);
  for (let r = m - 1; r >= 0; r--) {
    const rowCells = grid[r]!;
    for (let c = n - 1; c >= 0; c--) {
      const here = rowCells[c]!;
      const i = r * n + c;
      if (r === m - 1 && c === n - 1) cost[i] = here;
      else if (r === m - 1) cost[i] = here + cost[i + 1]!;
      else if (c === n - 1) cost[i] = here + cost[i + n]!;
      else cost[i] = here + Math.min(cost[i + n]!, cost[i + 1]!);
    }
  }

  const moves: string[] = [];
  let r = 0;
  let c = 0;
  while (r !== m - 1 || c !== n - 1) {
    const canDown = r + 1 < m;
    const canRight = c + 1 < n;
    // 'D' sorts before 'R', so take D whenever it is still optimal.
    if (canDown && (!canRight || cost[(r + 1) * n + c]! <= cost[r * n + c + 1]!)) {
      moves.push('D');
      r++;
    } else {
      moves.push('R');
      c++;
    }
  }
  return { sum: cost[0]!, path: moves.join('') };
}
