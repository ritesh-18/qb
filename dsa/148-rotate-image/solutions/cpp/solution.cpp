// 148 · Rotate Image
// rotateTimes: k quarter turns clockwise in place with O(1) extra space: one turn is a
//    transpose then mirroring each row; a half turn reverses every row and the row order;
//    three turns mirror first, then transpose. O(n²).
// L3 rotateRect: an m × n matrix becomes a new n × m matrix with out[c][r] = in[m-1-r][c]. O(m · n).

class Solution {
    static void assertSquare(const vector<vector<int>>& m) {
        for (auto& row : m)
            if (row.size() != m.size()) throw invalid_argument("matrix must be n x n");
    }

    static void transpose(vector<vector<int>>& m) {
        for (size_t i = 0; i < m.size(); i++)
            for (size_t j = i + 1; j < m.size(); j++) swap(m[i][j], m[j][i]);
    }

    static void reverseRows(vector<vector<int>>& m) {
        for (auto& row : m) reverse(row.begin(), row.end());
    }

public:
    void rotateTimes(vector<vector<int>>& matrix, int k) {
        assertSquare(matrix);
        int turns = ((k % 4) + 4) % 4;
        if (turns == 1) {
            transpose(matrix);
            reverseRows(matrix);
        } else if (turns == 2) {
            reverseRows(matrix);
            reverse(matrix.begin(), matrix.end());
        } else if (turns == 3) {
            reverseRows(matrix);
            transpose(matrix);
        }
    }

    vector<vector<int>> rotateRect(vector<vector<int>>& matrix) {
        size_t m = matrix.size();
        if (m == 0) return {};
        size_t n = matrix[0].size();
        for (auto& row : matrix)
            if (row.size() != n) throw invalid_argument("rows must all have the same length");
        vector<vector<int>> out(n, vector<int>(m));
        for (size_t c = 0; c < n; c++)
            for (size_t r = 0; r < m; r++) out[c][r] = matrix[m - 1 - r][c];
        return out;
    }
};
