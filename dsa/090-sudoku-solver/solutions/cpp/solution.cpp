// 090 · Sudoku Solver
// Bitmask backtracking that always branches on the empty cell with the fewest
// candidates (MRV). L1/L2 solveSudoku fills the board in place; L3 countSolutions
// stops once `limit` solutions are found.

class Solution {
    static constexpr int ALL = 0x1ff;  // bit d-1 means digit d

    struct State {
        array<int, 81> grid{};  // 0 = empty
        array<int, 9> rows{}, cols{}, boxes{};
    };

    static int boxOf(int r, int c) { return r / 3 * 3 + c / 3; }

    // Returns false if two givens clash; throws on a malformed board.
    static bool parse(const vector<vector<string>>& board, State& s) {
        if (board.size() != 9) throw invalid_argument("board must be 9 x 9");
        for (auto& row : board) {
            if (row.size() != 9) throw invalid_argument("board must be 9 x 9");
            for (auto& ch : row)
                if (ch != "." && !(ch.size() == 1 && ch[0] >= '1' && ch[0] <= '9'))
                    throw invalid_argument("invalid cell " + ch);
        }
        for (int r = 0; r < 9; r++)
            for (int c = 0; c < 9; c++) {
                if (board[r][c] == ".") continue;
                int d = board[r][c][0] - '0', bit = 1 << (d - 1), b = boxOf(r, c);
                if ((s.rows[r] | s.cols[c] | s.boxes[b]) & bit) return false;
                s.rows[r] |= bit;
                s.cols[c] |= bit;
                s.boxes[b] |= bit;
                s.grid[r * 9 + c] = d;
            }
        return true;
    }

    // Calls onSolution for each full grid; stops as soon as it returns true.
    static bool search(State& s, const function<bool()>& onSolution) {
        int best = -1, bestMask = 0, bestCount = 10;
        for (int i = 0; i < 81; i++) {
            if (s.grid[i]) continue;
            int r = i / 9, c = i % 9;
            int mask = ALL & ~(s.rows[r] | s.cols[c] | s.boxes[boxOf(r, c)]);
            int count = __builtin_popcount(mask);
            if (count < bestCount) {
                best = i;
                bestMask = mask;
                bestCount = count;
                if (count <= 1) break;  // forced or dead: can't do better
            }
        }
        if (best == -1) return onSolution();
        if (bestCount == 0) return false;
        int r = best / 9, c = best % 9, b = boxOf(r, c);
        for (int mask = bestMask; mask; mask &= mask - 1) {
            int bit = mask & -mask;
            s.rows[r] |= bit;
            s.cols[c] |= bit;
            s.boxes[b] |= bit;
            s.grid[best] = __builtin_ctz(bit) + 1;
            if (search(s, onSolution)) return true;
            s.rows[r] &= ~bit;
            s.cols[c] &= ~bit;
            s.boxes[b] &= ~bit;
            s.grid[best] = 0;
        }
        return false;
    }

public:
    bool solveSudoku(vector<vector<string>>& board) {
        State s;
        if (!parse(board, s)) return false;
        if (!search(s, [] { return true; })) return false;  // board left untouched
        for (int i = 0; i < 81; i++) board[i / 9][i % 9] = string(1, char('0' + s.grid[i]));
        return true;
    }

    int countSolutions(vector<vector<string>>& board, int limit) {
        if (limit < 1) throw invalid_argument("limit must be an integer >= 1");
        State s;
        if (!parse(board, s)) return 0;
        int count = 0;
        search(s, [&] { return ++count >= limit; });
        return count;
    }
};
