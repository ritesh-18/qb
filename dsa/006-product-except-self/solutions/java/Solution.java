// L1/L2 productExceptSelf: prefix products left-to-right, then a running suffix product
//   right-to-left, O(n) time, O(1) extra space besides the output.
// L3 constructProductMatrix: the same two passes over the grid in row-major order, mod 12345.
import java.util.*;

class Solution {
    public long[] productExceptSelf(int[] nums) {
        int n = nums.length;
        long[] out = new long[n];
        long left = 1;
        for (int i = 0; i < n; i++) {
            out[i] = left;
            left *= nums[i];
        }
        long right = 1;
        for (int i = n - 1; i >= 0; i--) {
            out[i] *= right;
            right *= nums[i];
        }
        return out;
    }

    private static final int MOD = 12345;

    public int[][] constructProductMatrix(int[][] grid) {
        int rows = grid.length;
        int[][] out = new int[rows][];
        for (int r = 0; r < rows; r++) out[r] = new int[grid[r].length];

        long left = 1;
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < grid[r].length; c++) {
                out[r][c] = (int) left;
                left = left * (grid[r][c] % MOD) % MOD;
            }
        long right = 1;
        for (int r = rows - 1; r >= 0; r--)
            for (int c = grid[r].length - 1; c >= 0; c--) {
                out[r][c] = (int) (out[r][c] * right % MOD);
                right = right * (grid[r][c] % MOD) % MOD;
            }
        return out;
    }
}
