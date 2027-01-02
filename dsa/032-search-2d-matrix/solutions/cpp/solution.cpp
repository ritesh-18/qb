// Search a 2D Matrix.
// L1/L2 searchMatrix, locate: binary search over the matrix as one sorted array of m*n cells.
//    O(log(m n)) time, O(1) space.
// L3 searchMatrixII: staircase walk from the top-right corner. O(m + n).
// L3 kthSmallest: binary search on the value; count cells <= x with a staircase walk.
//    O((m + n) log(max - min)).

class Solution {
    // How many cells are <= x, walking from the bottom-left corner. O(m + n).
    static long long countLessOrEqual(const vector<vector<int>>& matrix, long long x) {
        int m = matrix.size(), n = matrix[0].size();
        int r = m - 1, c = 0;
        long long count = 0;
        while (r >= 0 && c < n) {
            if (matrix[r][c] <= x) {
                count += r + 1;  // this cell and everything above it
                c++;
            } else {
                r--;
            }
        }
        return count;
    }

public:
    bool searchMatrix(vector<vector<int>>& matrix, int target) { return locate(matrix, target).has_value(); }

    optional<vector<int>> locate(vector<vector<int>>& matrix, int target) {
        long long m = matrix.size(), n = m == 0 ? 0 : matrix[0].size();
        long long lo = 0, hi = m * n - 1;
        while (lo <= hi) {
            long long mid = lo + (hi - lo) / 2;
            int r = mid / n, c = mid % n;
            int v = matrix[r][c];
            if (v == target) return vector<int>{r, c};
            if (v < target) lo = mid + 1;
            else hi = mid - 1;
        }
        return nullopt;
    }

    bool searchMatrixII(vector<vector<int>>& matrix, int target) {
        int m = matrix.size();
        if (m == 0) return false;
        // Top-right corner: everything left is smaller, everything below is larger.
        int r = 0, c = (int)matrix[0].size() - 1;
        while (r < m && c >= 0) {
            int v = matrix[r][c];
            if (v == target) return true;
            if (v > target) c--;
            else r++;
        }
        return false;
    }

    int kthSmallest(vector<vector<int>>& matrix, int k) {
        long long m = matrix.size(), n = m == 0 ? 0 : matrix[0].size();
        if (k < 1 || k > m * n) throw RangeError("k must be in 1.." + to_string(m * n));
        // Smallest x with countLessOrEqual(x) >= k; it is always a real cell value.
        long long lo = matrix[0][0], hi = matrix[m - 1][n - 1];
        while (lo < hi) {
            long long mid = lo + (hi - lo) / 2;
            if (countLessOrEqual(matrix, mid) >= k) hi = mid;
            else lo = mid + 1;
        }
        return (int)lo;
    }
};
