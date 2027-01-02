// 150 · Set Matrix Zeroes
// L1/L2 setZeroes: O(1) extra space; row 0 and column 0 record which rows / columns to
//    zero, with two flags for row 0 and column 0 themselves. O(rows · cols).
// L3 gameOfLife: one step in place; bit 0 is the current state, bit 1 the next, so
//    neighbours still read the old value. O(rows · cols).

class Solution {
    static int assertRectangular(const vector<vector<int>>& m) {
        int cols = m.empty() ? 0 : m[0].size();
        for (auto& row : m)
            if ((int)row.size() != cols) throw invalid_argument("rows must all have the same length");
        return cols;
    }

public:
    void setZeroes(vector<vector<int>>& matrix) {
        int rows = matrix.size(), cols = assertRectangular(matrix);
        if (rows == 0 || cols == 0) return;
        bool firstRowZero = false, firstColZero = false;
        for (int c = 0; c < cols; c++) firstRowZero |= matrix[0][c] == 0;
        for (int r = 0; r < rows; r++) firstColZero |= matrix[r][0] == 0;
        for (int r = 1; r < rows; r++)
            for (int c = 1; c < cols; c++)
                if (matrix[r][c] == 0) matrix[0][c] = matrix[r][0] = 0;
        for (int r = 1; r < rows; r++)
            for (int c = 1; c < cols; c++)
                if (matrix[r][0] == 0 || matrix[0][c] == 0) matrix[r][c] = 0;
        if (firstRowZero) fill(matrix[0].begin(), matrix[0].end(), 0);
        if (firstColZero)
            for (int r = 0; r < rows; r++) matrix[r][0] = 0;
    }

    void gameOfLife(vector<vector<int>>& board) {
        int rows = board.size(), cols = assertRectangular(board);
        for (auto& row : board)
            for (int v : row)
                if (v != 0 && v != 1) throw invalid_argument("cells must be 0 or 1");
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++) {
                int live = 0;
                for (int dr = -1; dr <= 1; dr++)
                    for (int dc = -1; dc <= 1; dc++) {
                        if (dr == 0 && dc == 0) continue;
                        int nr = r + dr, nc = c + dc;
                        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) live += board[nr][nc] & 1;
                    }
                int alive = board[r][c] & 1;
                if ((alive && (live == 2 || live == 3)) || (!alive && live == 3)) board[r][c] |= 2;
            }
        for (auto& row : board)
            for (int& v : row) v >>= 1;
    }
};
