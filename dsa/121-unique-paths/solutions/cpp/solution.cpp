// 121 · Unique Paths
// L1 uniquePaths: one rolling row, row[c] += row[c - 1]. O(m · n) time, O(n) space.
// L2 uniquePathsWithObstacles: the same row DP, zeroing blocked cells, mod 1e9+7.
// L3 minPathSum: suffix-cost DP from the bottom-right, then walk forward preferring
//    'D' on ties. O(m · n).

class Solution {
    static constexpr int MOD = 1'000'000'007;

public:
    int uniquePaths(int m, int n) {
        if (m < 1 || n < 1) throw invalid_argument("m and n must be positive integers");
        vector<long long> row(n, 1);
        for (int r = 1; r < m; r++)
            for (int c = 1; c < n; c++) row[c] += row[c - 1];
        return row[n - 1];
    }

    int uniquePathsWithObstacles(vector<vector<int>>& grid) {
        int m = grid.size();
        if (m == 0 || grid[0].empty()) return 0;
        int n = grid[0].size();
        vector<int> dp(n, 0);
        dp[0] = 1;  // cleared below if the start itself is blocked
        for (int r = 0; r < m; r++)
            for (int c = 0; c < n; c++) {
                if (grid[r][c] == 1) dp[c] = 0;
                else if (c > 0) dp[c] = (dp[c] + dp[c - 1]) % MOD;
            }
        return dp[n - 1];
    }

    MinPathSumResult minPathSum(vector<vector<int>>& grid) {
        int m = grid.size(), n = m ? grid[0].size() : 0;
        if (m == 0 || n == 0) throw invalid_argument("grid must be non-empty");
        // cost[i] = cheapest sum from cell i to the bottom-right corner.
        vector<long long> cost((size_t)m * n);
        for (int r = m - 1; r >= 0; r--)
            for (int c = n - 1; c >= 0; c--) {
                size_t i = (size_t)r * n + c;
                long long here = grid[r][c];
                if (r == m - 1 && c == n - 1) cost[i] = here;
                else if (r == m - 1) cost[i] = here + cost[i + 1];
                else if (c == n - 1) cost[i] = here + cost[i + n];
                else cost[i] = here + min(cost[i + n], cost[i + 1]);
            }
        MinPathSumResult res;
        res.sum = cost[0];
        for (int r = 0, c = 0; r != m - 1 || c != n - 1;) {
            bool canDown = r + 1 < m, canRight = c + 1 < n;
            if (canDown && (!canRight || cost[(size_t)(r + 1) * n + c] <= cost[(size_t)r * n + c + 1])) {
                res.path += 'D';
                r++;
            } else {
                res.path += 'R';
                c++;
            }
        }
        return res;
    }
};
