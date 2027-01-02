// 086 · Word Search
// Backtracking DFS from every cell, with a letter-count precheck.
// L1/L2 exist: also start from the rarer end of the word. O(rows · cols · 3^len) worst case.
// L3 findPath: neighbours tried in (row, col) order, so the first path found is the
//    lexicographically smallest.

class Solution {
    // Up, left, right, down: sorted by (row, col).
    static constexpr int DR[4] = {-1, 0, 0, 1};
    static constexpr int DC[4] = {0, -1, 1, 0};

    static bool boardCanSpell(const vector<vector<string>>& board, const string& word,
                              unordered_map<string, int>& counts) {
        size_t cells = board.size() * (board.empty() ? 0 : board[0].size());
        if (word.size() > cells) return false;
        for (auto& row : board)
            for (auto& ch : row) counts[ch]++;
        unordered_map<string, int> need;
        for (char ch : word) need[string(1, ch)]++;
        for (auto& [ch, k] : need)
            if (counts[ch] < k) return false;
        return true;
    }

    static bool search(const vector<vector<string>>& board, const string& word,
                       vector<vector<int>>* path) {
        int rows = board.size(), cols = rows ? board[0].size() : 0;
        vector<char> visited(rows * cols, 0);
        function<bool(int, int, size_t)> dfs = [&](int r, int c, size_t i) -> bool {
            if (board[r][c].size() != 1 || board[r][c][0] != word[i]) return false;
            if (path) path->push_back({r, c});
            if (i + 1 == word.size()) return true;
            visited[r * cols + c] = 1;
            for (int d = 0; d < 4; d++) {
                int nr = r + DR[d], nc = c + DC[d];
                if (nr < 0 || nc < 0 || nr >= rows || nc >= cols || visited[nr * cols + nc]) continue;
                if (dfs(nr, nc, i + 1)) return true;
            }
            visited[r * cols + c] = 0;  // backtrack
            if (path) path->pop_back();
            return false;
        };
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++)
                if (dfs(r, c, 0)) return true;
        return false;
    }

public:
    bool exist(vector<vector<string>>& board, string& word) {
        if (word.empty()) return true;
        unordered_map<string, int> counts;
        if (!boardCanSpell(board, word, counts)) return false;
        // Start from the rarer end: fewer starting cells, far fewer doomed searches.
        string w = word;
        if (counts[string(1, word.back())] < counts[string(1, word[0])]) reverse(w.begin(), w.end());
        return search(board, w, nullptr);
    }

    optional<vector<vector<int>>> findPath(vector<vector<string>>& board, string& word) {
        if (word.empty()) return vector<vector<int>>{};
        unordered_map<string, int> counts;
        if (!boardCanSpell(board, word, counts)) return nullopt;
        // No reversal: it would change which path is lexicographically smallest.
        vector<vector<int>> path;
        if (search(board, word, &path)) return path;
        return nullopt;
    }
};
