// 096 · Rotting Oranges
// Multi-source BFS from every rotten orange at minute 0; FIFO order means the first
// time a fresh orange is reached is the earliest it can rot. O(rows · cols).
// L3 rotTimeline returns the minute each cell rots (-1 = never / not an orange),
//    optionally spreading diagonally too.

class Solution {
    static vector<int> bfsTimes(const vector<vector<int>>& grid, bool diagonal) {
        static const int DR[8] = {-1, 1, 0, 0, -1, -1, 1, 1};
        static const int DC[8] = {0, 0, -1, 1, -1, 1, -1, 1};
        int rows = grid.size(), cols = rows ? grid[0].size() : 0;
        vector<int> time(rows * cols, -1), queue;
        queue.reserve(rows * cols);
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++)
                if (grid[r][c] == 2) {
                    time[r * cols + c] = 0;
                    queue.push_back(r * cols + c);
                }
        int dirs = diagonal ? 8 : 4;
        for (size_t head = 0; head < queue.size(); head++) {
            int cell = queue[head], r = cell / cols, c = cell % cols;
            for (int d = 0; d < dirs; d++) {
                int nr = r + DR[d], nc = c + DC[d];
                if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                int n = nr * cols + nc;
                if (grid[nr][nc] == 1 && time[n] == -1) {
                    time[n] = time[cell] + 1;
                    queue.push_back(n);
                }
            }
        }
        return time;
    }

public:
    int orangesRotting(vector<vector<int>>& grid) {
        vector<int> time = bfsTimes(grid, false);
        int rows = grid.size(), cols = rows ? grid[0].size() : 0, minutes = 0;
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++) {
                if (grid[r][c] != 1) continue;
                int t = time[r * cols + c];
                if (t == -1) return -1;  // a fresh orange no rotten one can reach
                minutes = max(minutes, t);
            }
        return minutes;
    }

    vector<vector<int>> rotTimeline(vector<vector<int>>& grid, RotOptions& options) {
        vector<int> time = bfsTimes(grid, options.diagonal.value_or(false));
        int rows = grid.size(), cols = rows ? grid[0].size() : 0;
        vector<vector<int>> out(rows);
        for (int r = 0; r < rows; r++) out[r].assign(time.begin() + r * cols, time.begin() + (r + 1) * cols);
        return out;
    }
};
