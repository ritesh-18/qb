// Trapping Rain Water.
// L1/L2 trap: two pointers; process the side whose running max is lower, since its water level is
//    already decided. O(n) time, O(1) space.
// L3 trapRainWater2D: min-heap of (level, cell) seeded with the border; always expand the lowest point
//    of the wall, filling each neighbour up to that level. O(R C log(R C)).

class Solution {
public:
    long long trap(vector<int>& heights) {
        int i = 0, j = (int)heights.size() - 1;
        int leftMax = 0, rightMax = 0;
        long long water = 0;
        while (i < j) {
            if (heights[i] < heights[j]) {
                leftMax = max(leftMax, heights[i]);
                water += leftMax - heights[i++];
            } else {
                rightMax = max(rightMax, heights[j]);
                water += rightMax - heights[j--];
            }
        }
        return water;
    }

    int trapRainWater2D(vector<vector<int>>& grid) {
        int rows = grid.size();
        if (rows == 0) return 0;
        int cols = grid[0].size();
        for (auto& row : grid)
            if ((int)row.size() != cols) throw invalid_argument("all rows must have the same length");
        if (rows < 3 || cols < 3) return 0;

        using Cell = pair<int, int>;  // (level, r * cols + c)
        priority_queue<Cell, vector<Cell>, greater<Cell>> heap;
        vector<char> visited(rows * cols, 0);
        auto push = [&](int r, int c, int level) {
            visited[r * cols + c] = 1;
            heap.push({level, r * cols + c});
        };
        for (int r = 0; r < rows; r++) {
            push(r, 0, grid[r][0]);
            push(r, cols - 1, grid[r][cols - 1]);
        }
        for (int c = 1; c < cols - 1; c++) {
            push(0, c, grid[0][c]);
            push(rows - 1, c, grid[rows - 1][c]);
        }

        const int dr[] = {1, -1, 0, 0}, dc[] = {0, 0, 1, -1};
        long long water = 0;
        while (!heap.empty()) {
            auto [level, cell] = heap.top();
            heap.pop();
            int r = cell / cols, c = cell % cols;
            for (int d = 0; d < 4; d++) {
                int nr = r + dr[d], nc = c + dc[d];
                if (nr < 0 || nc < 0 || nr >= rows || nc >= cols || visited[nr * cols + nc]) continue;
                int h = grid[nr][nc];
                if (h < level) water += level - h;
                push(nr, nc, max(h, level));
            }
        }
        return (int)water;
    }
};
