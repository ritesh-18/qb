// 091 · Number of Islands
// L1/L2 numIslands: iterative flood fill with an explicit stack and a separate "seen"
//    array (the caller's grid is untouched). O(rows · cols).
// L3 numIslandsII: union-find with path compression and union by size; each added cell
//    merges with its land neighbours. O(k · α(rows · cols)).

class Solution {
public:
    int numIslands(vector<vector<int>>& grid) {
        int rows = grid.size(), cols = rows ? grid[0].size() : 0;
        if (rows == 0 || cols == 0) return 0;
        vector<char> seen(rows * cols, 0);
        vector<int> stack;
        int islands = 0;
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++) {
                if (grid[r][c] != 1 || seen[r * cols + c]) continue;
                islands++;
                seen[r * cols + c] = 1;  // mark on push, so nothing is pushed twice
                stack.push_back(r * cols + c);
                while (!stack.empty()) {
                    int cell = stack.back();
                    stack.pop_back();
                    int cr = cell / cols, cc = cell % cols;
                    auto visit = [&](int nr, int nc) {
                        int idx = nr * cols + nc;
                        if (grid[nr][nc] == 1 && !seen[idx]) {
                            seen[idx] = 1;
                            stack.push_back(idx);
                        }
                    };
                    if (cr > 0) visit(cr - 1, cc);
                    if (cr + 1 < rows) visit(cr + 1, cc);
                    if (cc > 0) visit(cr, cc - 1);
                    if (cc + 1 < cols) visit(cr, cc + 1);
                }
            }
        return islands;
    }

    vector<int> numIslandsII(int rows, int cols, vector<vector<int>>& positions) {
        vector<int> parent((size_t)rows * cols, -1);  // -1 means water
        vector<int> size((size_t)rows * cols, 0);
        auto find = [&](int x) {
            int root = x;
            while (parent[root] != root) root = parent[root];
            while (parent[x] != root) {  // path compression
                int next = parent[x];
                parent[x] = root;
                x = next;
            }
            return root;
        };
        static const int DR[4] = {-1, 1, 0, 0}, DC[4] = {0, 0, -1, 1};
        int islands = 0;
        vector<int> result;
        result.reserve(positions.size());
        for (auto& p : positions) {
            int r = p[0], c = p[1];
            if (r < 0 || r >= rows || c < 0 || c >= cols)
                throw invalid_argument("position is outside the grid");
            int idx = r * cols + c;
            if (parent[idx] != -1) {  // already land
                result.push_back(islands);
                continue;
            }
            parent[idx] = idx;
            size[idx] = 1;
            islands++;
            for (int d = 0; d < 4; d++) {
                int nr = r + DR[d], nc = c + DC[d];
                if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                int n = nr * cols + nc;
                if (parent[n] == -1) continue;
                int a = find(idx), b = find(n);
                if (a == b) continue;
                if (size[a] < size[b]) swap(a, b);  // union by size
                parent[b] = a;
                size[a] += size[b];
                islands--;  // two islands became one
            }
            result.push_back(islands);
        }
        return result;
    }
};
