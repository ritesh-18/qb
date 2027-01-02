// L1: one-row DP: row[c] += row[c - 1] for every row: O(m * n) time, O(n) space.
// L2: the same rolling row, zeroing obstacle cells, mod 1e9+7.
// L3: suffix DP of the cheapest cost to the goal from each cell, then walk from the start preferring
//     'D' on ties: O(m * n).
import java.util.*;

class Solution {
    private static final int MOD = 1_000_000_007;

    public int uniquePaths(int m, int n) {
        if (m < 1 || n < 1) throw new IllegalArgumentException("m and n must be positive integers");
        long[] row = new long[n];
        Arrays.fill(row, 1);
        for (int r = 1; r < m; r++) {
            for (int c = 1; c < n; c++) row[c] += row[c - 1];
        }
        return (int) row[n - 1];
    }

    public int uniquePathsWithObstacles(int[][] grid) {
        int m = grid.length;
        if (m == 0 || grid[0].length == 0) return 0;
        int n = grid[0].length;
        int[] dp = new int[n];
        dp[0] = 1; // cleared below if the start itself is blocked
        for (int[] row : grid) {
            for (int c = 0; c < n; c++) {
                if (row[c] == 1) dp[c] = 0;
                else if (c > 0) dp[c] = (dp[c] + dp[c - 1]) % MOD;
            }
        }
        return dp[n - 1];
    }

    public MinPathSumResult minPathSum(int[][] grid) {
        int m = grid.length, n = m == 0 ? 0 : grid[0].length;
        if (m == 0 || n == 0) throw new IllegalArgumentException("grid must be non-empty");
        long[][] cost = new long[m][n];
        for (int r = m - 1; r >= 0; r--) {
            for (int c = n - 1; c >= 0; c--) {
                long here = grid[r][c];
                if (r == m - 1 && c == n - 1) cost[r][c] = here;
                else if (r == m - 1) cost[r][c] = here + cost[r][c + 1];
                else if (c == n - 1) cost[r][c] = here + cost[r + 1][c];
                else cost[r][c] = here + Math.min(cost[r + 1][c], cost[r][c + 1]);
            }
        }
        StringBuilder moves = new StringBuilder();
        int r = 0, c = 0;
        while (r != m - 1 || c != n - 1) {
            boolean canDown = r + 1 < m, canRight = c + 1 < n;
            if (canDown && (!canRight || cost[r + 1][c] <= cost[r][c + 1])) {
                moves.append('D');
                r++;
            } else {
                moves.append('R');
                c++;
            }
        }
        return new MinPathSumResult((int) cost[0][0], moves.toString());
    }
}
