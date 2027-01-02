// 089 · N-Queens
// L1 solveNQueens: row-by-row backtracking with column / diagonal flags. O(n!).
// L2 totalNQueens: the same search on bitmasks, counting only.
// L3 completeQueens: fixed queens claim their lines first; rows filled top to bottom with
//    columns in increasing order, so the first full board is the lexicographically smallest.

class Solution {
    static void assertSize(int n) {
        if (n < 1) throw invalid_argument("n must be an integer >= 1");
    }

public:
    vector<vector<string>> solveNQueens(int n) {
        assertSize(n);
        vector<vector<string>> out;
        vector<int> cols;
        vector<bool> usedCol(n), usedDiag(2 * n), usedAnti(2 * n);
        function<void(int)> place = [&](int r) {
            if (r == n) {
                vector<string> board;
                for (int c : cols) board.push_back(string(c, '.') + 'Q' + string(n - c - 1, '.'));
                out.push_back(board);
                return;
            }
            for (int c = 0; c < n; c++) {
                if (usedCol[c] || usedDiag[r + c] || usedAnti[r - c + n]) continue;
                usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = true;
                cols.push_back(c);
                place(r + 1);
                cols.pop_back();
                usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = false;
            }
        };
        place(0);
        return out;
    }

    int totalNQueens(int n) {
        assertSize(n);
        if (n > 30) throw invalid_argument("n must be at most 30 for the bitmask version");
        const unsigned full = (1u << n) - 1;
        int count = 0;
        // cols, left, right: columns attacked in the current row.
        function<void(unsigned, unsigned, unsigned)> go = [&](unsigned cols, unsigned left, unsigned right) {
            if (cols == full) {
                count++;
                return;
            }
            unsigned avail = full & ~(cols | left | right);
            while (avail) {
                unsigned bit = avail & -avail;  // lowest free column
                avail ^= bit;
                go(cols | bit, ((left | bit) << 1) & full, (right | bit) >> 1);
            }
        };
        go(0, 0, 0);
        return count;
    }

    optional<vector<int>> completeQueens(int n, vector<int>& placed) {
        assertSize(n);
        if ((int)placed.size() != n) throw invalid_argument("placed must have length n");
        for (int c : placed)
            if (c < -1 || c >= n) throw invalid_argument("invalid column");
        vector<bool> usedCol(n), usedDiag(2 * n), usedAnti(2 * n);
        for (int r = 0; r < n; r++) {
            int c = placed[r];
            if (c == -1) continue;
            if (usedCol[c] || usedDiag[r + c] || usedAnti[r - c + n]) return nullopt;
            usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = true;
        }
        vector<int> cols = placed;
        function<bool(int)> fill = [&](int r) -> bool {
            if (r == n) return true;
            if (placed[r] != -1) return fill(r + 1);
            for (int c = 0; c < n; c++) {
                if (usedCol[c] || usedDiag[r + c] || usedAnti[r - c + n]) continue;
                usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = true;
                cols[r] = c;
                if (fill(r + 1)) return true;
                usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = false;
            }
            cols[r] = -1;
            return false;
        };
        if (fill(0)) return cols;
        return nullopt;
    }
};
