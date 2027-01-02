// 093 · Max Area of Island
// Label every island once with an iterative flood fill (id + area). O(rows · cols).
// L3 largestIslandWithOneFlip: for each water cell, add the areas of the distinct
//    neighbouring islands plus one.

class Solution {
    struct Labels {
        int rows = 0, cols = 0;
        vector<int> label;  // island id (1, 2, ...) or 0 for water
        vector<int> area;   // area[id]; area[0] unused
    };

    static Labels labelIslands(const vector<vector<int>>& grid) {
        Labels L;
        L.rows = grid.size();
        L.cols = L.rows ? grid[0].size() : 0;
        int rows = L.rows, cols = L.cols;
        L.label.assign(rows * cols, 0);
        L.area = {0};
        vector<int> stack;
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++) {
                int start = r * cols + c;
                if (grid[r][c] != 1 || L.label[start]) continue;
                int id = L.area.size(), size = 0;
                L.label[start] = id;
                stack.push_back(start);
                while (!stack.empty()) {
                    int cell = stack.back();
                    stack.pop_back();
                    size++;
                    int cr = cell / cols, cc = cell % cols;
                    auto push = [&](int nr, int nc) {
                        int n = nr * cols + nc;
                        if (grid[nr][nc] == 1 && !L.label[n]) {
                            L.label[n] = id;
                            stack.push_back(n);
                        }
                    };
                    if (cr > 0) push(cr - 1, cc);
                    if (cr + 1 < rows) push(cr + 1, cc);
                    if (cc > 0) push(cr, cc - 1);
                    if (cc + 1 < cols) push(cr, cc + 1);
                }
                L.area.push_back(size);
            }
        return L;
    }

public:
    int maxAreaOfIsland(vector<vector<int>>& grid) {
        Labels L = labelIslands(grid);
        return *max_element(L.area.begin(), L.area.end());
    }

    int largestIslandWithOneFlip(vector<vector<int>>& grid) {
        Labels L = labelIslands(grid);
        int rows = L.rows, cols = L.cols;
        int best = *max_element(L.area.begin(), L.area.end());  // flipping nothing is allowed
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++) {
                if (grid[r][c] == 1) continue;
                // An island can touch this cell from two sides: de-duplicate the ids.
                int ids[4], k = 0, total = 1;
                auto consider = [&](int nr, int nc) {
                    int id = L.label[nr * cols + nc];
                    if (id == 0 || find(ids, ids + k, id) != ids + k) return;
                    ids[k++] = id;
                    total += L.area[id];
                };
                if (r > 0) consider(r - 1, c);
                if (r + 1 < rows) consider(r + 1, c);
                if (c > 0) consider(r, c - 1);
                if (c + 1 < cols) consider(r, c + 1);
                best = max(best, total);
            }
        return best;
    }
};
