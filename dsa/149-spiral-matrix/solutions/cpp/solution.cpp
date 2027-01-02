// 149 · Spiral Matrix
// L1 spiralOrder: shrink four boundaries ring by ring. O(rows · cols).
// L2 spiralCellAt: binary search the ring containing step k (ring L starts after
//    rows·cols - (rows-2L)(cols-2L) cells), then place k on that ring's four sides. O(log min(rows, cols)).
// L3 generateSpiral: walk, turning right whenever the next cell is outside or filled. O(rows · cols).

class Solution {
    static long long cellsBefore(long long rows, long long cols, long long layer) {
        return rows * cols - (rows - 2 * layer) * (cols - 2 * layer);
    }

public:
    vector<int> spiralOrder(vector<vector<int>>& matrix) {
        int rows = matrix.size();
        if (rows == 0) return {};
        int cols = matrix[0].size();
        for (auto& row : matrix)
            if ((int)row.size() != cols) throw invalid_argument("rows must all have the same length");
        vector<int> out;
        out.reserve((size_t)rows * cols);
        int top = 0, bottom = rows - 1, left = 0, right = cols - 1;
        while (top <= bottom && left <= right) {
            for (int c = left; c <= right; c++) out.push_back(matrix[top][c]);
            top++;
            for (int r = top; r <= bottom; r++) out.push_back(matrix[r][right]);
            right--;
            if (top <= bottom) {
                for (int c = right; c >= left; c--) out.push_back(matrix[bottom][c]);
                bottom--;
            }
            if (left <= right) {
                for (int r = bottom; r >= top; r--) out.push_back(matrix[r][left]);
                left++;
            }
        }
        return out;
    }

    vector<int> spiralCellAt(int rows, int cols, long long k) {
        if (rows < 1) throw invalid_argument("rows must be a positive integer");
        if (cols < 1) throw invalid_argument("cols must be a positive integer");
        if (k < 0 || k >= (long long)rows * cols) throw invalid_argument("k out of range");
        long long lo = 0, hi = (min(rows, cols) + 1) / 2 - 1;
        while (lo < hi) {
            long long mid = (lo + hi + 1) / 2;
            if (cellsBefore(rows, cols, mid) <= k) lo = mid;
            else hi = mid - 1;
        }
        long long L = lo, o = k - cellsBefore(rows, cols, L), h = rows - 2 * L, w = cols - 2 * L;
        auto cell = [](long long r, long long c) { return vector<int>{(int)r, (int)c}; };
        if (h == 1) return cell(L, L + o);
        if (w == 1) return cell(L + o, L);
        if (o < w) return cell(L, L + o);  // top row, left to right
        o -= w;
        if (o < h - 1) return cell(L + 1 + o, L + w - 1);  // right column, downwards
        o -= h - 1;
        if (o < w - 1) return cell(L + h - 1, L + w - 2 - o);  // bottom row, right to left
        o -= w - 1;
        return cell(L + h - 2 - o, L);  // left column, upwards
    }

    vector<vector<int>> generateSpiral(int rows, int cols) {
        if (rows < 0 || cols < 0) throw invalid_argument("rows and cols must be non-negative integers");
        if (rows == 0 || cols == 0) return {};
        static const int DR[4] = {0, 1, 0, -1}, DC[4] = {1, 0, -1, 0};
        vector<vector<int>> out(rows, vector<int>(cols, 0));
        int r = 0, c = 0, d = 0;
        for (int v = 1; v <= rows * cols; v++) {
            out[r][c] = v;
            int nr = r + DR[d], nc = c + DC[d];
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || out[nr][nc] != 0) d = (d + 1) % 4;
            r += DR[d];
            c += DC[d];
        }
        return out;
    }
};
