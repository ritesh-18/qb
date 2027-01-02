// L1/L2 searchMatrix, locate: binary search over the matrix as one sorted array of m*n cells, O(log(mn)).
// L3 searchMatrixII: staircase walk from the top-right corner, O(m + n).
// L3 kthSmallest: binary search on the value, counting cells <= x with a staircase walk,
//   O((m + n) log(range)).
import java.util.*;

class Solution {
    public boolean searchMatrix(int[][] matrix, int target) {
        return locate(matrix, target) != null;
    }

    public int[] locate(int[][] matrix, int target) {
        int m = matrix.length, n = m == 0 ? 0 : matrix[0].length;
        long lo = 0, hi = (long) m * n - 1;
        while (lo <= hi) {
            long mid = lo + (hi - lo) / 2;
            int r = (int) (mid / n), c = (int) (mid % n); // index i is cell (i / n, i % n)
            int v = matrix[r][c];
            if (v == target) return new int[] { r, c };
            if (v < target) lo = mid + 1;
            else hi = mid - 1;
        }
        return null;
    }

    public boolean searchMatrixII(int[][] matrix, int target) {
        int m = matrix.length;
        if (m == 0) return false;
        // Top-right corner: everything to the left is smaller, everything below is larger.
        int r = 0, c = matrix[0].length - 1;
        while (r < m && c >= 0) {
            int v = matrix[r][c];
            if (v == target) return true;
            if (v > target) c--;
            else r++;
        }
        return false;
    }

    /** Cells <= x, by a staircase walk from the bottom-left corner. */
    private static long countLessOrEqual(int[][] matrix, long x) {
        int r = matrix.length - 1, c = 0, n = matrix[0].length;
        long count = 0;
        while (r >= 0 && c < n) {
            if (matrix[r][c] <= x) {
                count += r + 1; // this cell and everything above it
                c++;
            } else r--;
        }
        return count;
    }

    public int kthSmallest(int[][] matrix, int k) {
        int m = matrix.length, n = m == 0 ? 0 : matrix[0].length;
        if (k < 1 || (long) k > (long) m * n) throw new IllegalArgumentException("k must be in 1.." + (long) m * n);
        // Smallest x with countLessOrEqual(x) >= k; it is always a real cell value.
        long lo = matrix[0][0], hi = matrix[m - 1][n - 1];
        while (lo < hi) {
            long mid = lo + Math.floorDiv(hi - lo, 2);
            if (countLessOrEqual(matrix, mid) >= k) hi = mid;
            else lo = mid + 1;
        }
        return (int) lo;
    }
}
