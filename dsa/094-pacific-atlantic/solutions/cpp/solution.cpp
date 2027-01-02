// 094 · Pacific Atlantic Water Flow
// Multi-source BFS uphill from each ocean's edges; a cell counts when every ocean
// reaches it. O(oceans · rows · cols).

class Solution {
public:
    vector<vector<int>> pacificAtlantic(vector<vector<int>>& heights) {
        vector<vector<string>> oceans = {{"top", "left"}, {"bottom", "right"}};
        return drainsToAll(heights, oceans);
    }

    vector<vector<int>> drainsToAll(vector<vector<int>>& heights, vector<vector<string>>& oceans) {
        if (oceans.empty()) throw invalid_argument("at least one ocean is required");
        for (auto& ocean : oceans) {
            if (ocean.empty()) throw invalid_argument("an ocean needs at least one edge");
            for (auto& e : ocean)
                if (e != "top" && e != "bottom" && e != "left" && e != "right")
                    throw invalid_argument("unknown edge: " + e);
        }
        int rows = heights.size(), cols = rows ? heights[0].size() : 0;
        if (rows == 0 || cols == 0) return {};
        vector<int> reachedBy(rows * cols, 0);  // how many oceans each cell drains into
        vector<char> seen(rows * cols);
        vector<int> queue(rows * cols);
        for (auto& ocean : oceans) {
            fill(seen.begin(), seen.end(), 0);
            int head = 0, tail = 0;
            auto seed = [&](int idx) {
                if (!seen[idx]) {
                    seen[idx] = 1;
                    queue[tail++] = idx;
                }
            };
            for (auto& e : ocean) {
                if (e == "top") for (int c = 0; c < cols; c++) seed(c);
                if (e == "bottom") for (int c = 0; c < cols; c++) seed((rows - 1) * cols + c);
                if (e == "left") for (int r = 0; r < rows; r++) seed(r * cols);
                if (e == "right") for (int r = 0; r < rows; r++) seed(r * cols + cols - 1);
            }
            // Walk uphill: a neighbour at least as high can flow down to us.
            while (head < tail) {
                int cell = queue[head++], r = cell / cols, c = cell % cols;
                int here = heights[r][c];
                auto tryCell = [&](int nr, int nc) {
                    int n = nr * cols + nc;
                    if (!seen[n] && heights[nr][nc] >= here) {
                        seen[n] = 1;
                        queue[tail++] = n;
                    }
                };
                if (r > 0) tryCell(r - 1, c);
                if (r + 1 < rows) tryCell(r + 1, c);
                if (c > 0) tryCell(r, c - 1);
                if (c + 1 < cols) tryCell(r, c + 1);
            }
            for (int i = 0; i < rows * cols; i++) reachedBy[i] += seen[i];
        }
        vector<vector<int>> result;
        for (int i = 0; i < rows * cols; i++)
            if (reachedBy[i] == (int)oceans.size()) result.push_back({i / cols, i % cols});
        return result;
    }
};
