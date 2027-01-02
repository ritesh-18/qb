// Product of Array Except Self.
// L1/L2 productExceptSelf: prefix products written into the output, then a running suffix product
//    multiplied in on the way back. O(n) time, O(1) extra space besides the output.
// L3 constructProductMatrix: the same two passes over the grid in row-major order, modulo 12345.
//    O(rows * cols).

class Solution {
public:
    vector<long long> productExceptSelf(vector<int>& nums) {
        int n = nums.size();
        vector<long long> out(n);
        long long left = 1;
        for (int i = 0; i < n; i++) {
            out[i] = left;
            left *= nums[i];
        }
        long long right = 1;
        for (int i = n - 1; i >= 0; i--) {
            out[i] *= right;
            right *= nums[i];
        }
        return out;
    }

    vector<vector<int>> constructProductMatrix(vector<vector<int>>& grid) {
        const long long MOD = 12345;
        int rows = grid.size();
        vector<vector<int>> out(rows);
        for (int r = 0; r < rows; r++) out[r].resize(grid[r].size());

        long long left = 1;
        for (int r = 0; r < rows; r++)
            for (size_t c = 0; c < grid[r].size(); c++) {
                out[r][c] = left;
                left = left * (grid[r][c] % MOD) % MOD;
            }
        long long right = 1;
        for (int r = rows - 1; r >= 0; r--)
            for (int c = (int)grid[r].size() - 1; c >= 0; c--) {
                out[r][c] = out[r][c] * right % MOD;
                right = right * (grid[r][c] % MOD) % MOD;
            }
        return out;
    }
};
