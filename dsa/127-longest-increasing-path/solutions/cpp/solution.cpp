// 127 · Longest Increasing Path in a Matrix
// Topological peeling (Kahn's algorithm) instead of recursive DFS: cells with no larger
// neighbour are sinks (length 1); processing them lets each smaller neighbour extend its
// path. No recursion, so huge monotone grids are safe. O(m · n).
// L3 longestIncreasingPathCells: start at the longest cell and follow len - 1 upwards.

class Solution {
    static constexpr int DR[4] = {1, -1, 0, 0}, DC[4] = {0, 0, 1, -1};

    // len[i] = longest increasing path starting at cell i.
    template <class T>
    static vector<int> longestFrom(const vector<vector<T>>& matrix) {
        int m = matrix.size(), n = m ? matrix[0].size() : 0, size = m * n;
        vector<int> len(size, 0), out(size, 0), queue;
        queue.reserve(size);
        for (int i = 0; i < size; i++) {
            int r = i / n, c = i % n, k = 0;
            for (int d = 0; d < 4; d++) {
                int nr = r + DR[d], nc = c + DC[d];
                if (nr >= 0 && nr < m && nc >= 0 && nc < n && matrix[nr][nc] > matrix[r][c]) k++;
            }
            out[i] = k;  // number of larger neighbours still unprocessed
            if (k == 0) {
                len[i] = 1;
                queue.push_back(i);
            }
        }
        for (size_t head = 0; head < queue.size(); head++) {
            int i = queue[head], r = i / n, c = i % n;
            for (int d = 0; d < 4; d++) {
                int nr = r + DR[d], nc = c + DC[d];
                if (nr < 0 || nr >= m || nc < 0 || nc >= n) continue;
                if (matrix[nr][nc] >= matrix[r][c]) continue;  // only smaller neighbours step up into i
                int j = nr * n + nc;
                len[j] = max(len[j], len[i] + 1);
                if (--out[j] == 0) queue.push_back(j);
            }
        }
        return len;
    }

public:
    int longestIncreasingPath(vector<vector<long long>>& matrix) {
        vector<int> len = longestFrom(matrix);
        return len.empty() ? 0 : *max_element(len.begin(), len.end());
    }

    vector<vector<int>> longestIncreasingPathCells(vector<vector<int>>& matrix) {
        vector<int> len = longestFrom(matrix);
        if (len.empty()) return {};
        int m = matrix.size(), n = matrix[0].size();
        int i = max_element(len.begin(), len.end()) - len.begin();  // first longest cell
        vector<vector<int>> path;
        for (;;) {
            int r = i / n, c = i % n;
            path.push_back({r, c});
            if (len[i] == 1) break;
            for (int d = 0; d < 4; d++) {
                int nr = r + DR[d], nc = c + DC[d];
                if (nr < 0 || nr >= m || nc < 0 || nc >= n) continue;
                int j = nr * n + nc;
                if (matrix[nr][nc] > matrix[r][c] && len[j] == len[i] - 1) {
                    i = j;
                    break;
                }
            }
        }
        return path;
    }
};
