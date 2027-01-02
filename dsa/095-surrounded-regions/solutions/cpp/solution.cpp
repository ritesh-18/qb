// 095 · Surrounded Regions
// L1/L2 solve: multi-source BFS from every border 'O' marks the safe cells; every other
//    'O' is captured. O(rows · cols).
// L3 countClosedRegions: flood each 'O' region fully and count those that never touch
//    the border. O(rows · cols).

class Solution {
public:
    void solve(vector<vector<string>>& board) {
        int rows = board.size(), cols = rows ? board[0].size() : 0;
        if (rows == 0 || cols == 0) return;
        vector<char> safe(rows * cols, 0);
        vector<int> queue;
        queue.reserve(rows * cols);
        auto seed = [&](int r, int c) {
            int idx = r * cols + c;
            if (board[r][c] == "O" && !safe[idx]) {
                safe[idx] = 1;
                queue.push_back(idx);
            }
        };
        for (int c = 0; c < cols; c++) {
            seed(0, c);
            seed(rows - 1, c);
        }
        for (int r = 0; r < rows; r++) {
            seed(r, 0);
            seed(r, cols - 1);
        }
        for (size_t head = 0; head < queue.size(); head++) {
            int r = queue[head] / cols, c = queue[head] % cols;
            if (r > 0) seed(r - 1, c);
            if (r + 1 < rows) seed(r + 1, c);
            if (c > 0) seed(r, c - 1);
            if (c + 1 < cols) seed(r, c + 1);
        }
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++)
                if (board[r][c] == "O" && !safe[r * cols + c]) board[r][c] = "X";
    }

    int countClosedRegions(vector<vector<string>>& board) {
        int rows = board.size(), cols = rows ? board[0].size() : 0;
        vector<char> seen(rows * cols, 0);
        vector<int> stack;
        int closed = 0;
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++) {
                int start = r * cols + c;
                if (board[r][c] != "O" || seen[start]) continue;
                // Flood the whole region (never stop early) and note any border cell.
                bool touchesBorder = false;
                seen[start] = 1;
                stack.push_back(start);
                while (!stack.empty()) {
                    int cell = stack.back();
                    stack.pop_back();
                    int cr = cell / cols, cc = cell % cols;
                    if (cr == 0 || cc == 0 || cr == rows - 1 || cc == cols - 1) touchesBorder = true;
                    auto push = [&](int nr, int nc) {
                        int n = nr * cols + nc;
                        if (board[nr][nc] == "O" && !seen[n]) {
                            seen[n] = 1;
                            stack.push_back(n);
                        }
                    };
                    if (cr > 0) push(cr - 1, cc);
                    if (cr + 1 < rows) push(cr + 1, cc);
                    if (cc > 0) push(cr, cc - 1);
                    if (cc + 1 < cols) push(cr, cc + 1);
                }
                if (!touchesBorder) closed++;
            }
        return closed;
    }
};
