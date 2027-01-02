// 107 · Swim in Rising Water
// L1/L2 swimInWater: "minimax" Dijkstra, where a path costs its highest cell.
//    O(N log N) for N cells.
// L3 minimumEffortPath: Kruskal-style union-find, adding neighbour steps cheapest first
//    until the corners connect. O(N log N).

class Solution {
    static void validate(const vector<vector<int>>& grid) {
        if (grid.empty() || grid[0].empty()) throw invalid_argument("grid must have at least one cell");
        for (auto& row : grid)
            if (row.size() != grid[0].size()) throw invalid_argument("grid rows must all have the same length");
    }

public:
    int swimInWater(vector<vector<int>>& grid) {
        validate(grid);
        int rows = grid.size(), cols = grid[0].size(), target = rows * cols - 1;
        vector<int> best(rows * cols, INT_MAX);
        using Item = pair<int, int>;  // (highest cell so far, cell)
        priority_queue<Item, vector<Item>, greater<Item>> heap;
        best[0] = grid[0][0];
        heap.push({best[0], 0});
        static const int DR[4] = {1, -1, 0, 0}, DC[4] = {0, 0, 1, -1};
        while (!heap.empty()) {
            auto [t, cell] = heap.top();
            heap.pop();
            if (t > best[cell]) continue;  // stale entry
            if (cell == target) return t;
            int r = cell / cols, c = cell % cols;
            for (int d = 0; d < 4; d++) {
                int nr = r + DR[d], nc = c + DC[d];
                if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                int next = nr * cols + nc, nt = max(t, grid[nr][nc]);
                if (nt < best[next]) {
                    best[next] = nt;
                    heap.push({nt, next});
                }
            }
        }
        return best[target];
    }

    int minimumEffortPath(vector<vector<int>>& heights) {
        validate(heights);
        int rows = heights.size(), cols = heights[0].size(), total = rows * cols;
        if (total == 1) return 0;
        vector<array<int, 3>> edges;  // (effort, a, b)
        edges.reserve(2 * total);
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++) {
                int id = r * cols + c, h = heights[r][c];
                if (c + 1 < cols) edges.push_back({abs(h - heights[r][c + 1]), id, id + 1});
                if (r + 1 < rows) edges.push_back({abs(h - heights[r + 1][c]), id, id + cols});
            }
        sort(edges.begin(), edges.end());
        vector<int> parent(total);
        iota(parent.begin(), parent.end(), 0);
        auto find = [&](int x) {
            while (parent[x] != x) x = parent[x] = parent[parent[x]];  // path halving
            return x;
        };
        for (auto& [effort, a, b] : edges) {
            int ra = find(a), rb = find(b);
            if (ra != rb) parent[ra] = rb;
            if (find(0) == find(total - 1)) return effort;
        }
        return 0;
    }
};
