// 142 · Word Search II
// One DFS per starting cell, guided by a trie of all words: a path is abandoned as soon
// as it leaves the trie. Found words are cleared from the trie (each reported once) and
// exhausted branches are pruned, so later searches get cheaper.
// O(cells · 4 · 3^(L-1)) worst case, usually far less.

class Solution {
    struct Node {
        unordered_map<string, int> children;  // one character -> node index
        int word = -1;                        // index into `words`, set where a word ends
    };

    static vector<Node> buildTrie(const vector<string>& words) {
        vector<Node> trie(1);
        for (int w = 0; w < (int)words.size(); w++) {
            const string& s = words[w];
            if (s.empty()) continue;
            int node = 0;
            for (size_t i = 0; i < s.size();) {
                unsigned char c = s[i];
                size_t len = c < 0x80 ? 1 : c < 0xE0 ? 2 : c < 0xF0 ? 3 : 4;  // one UTF-8 character
                string ch = s.substr(i, len);
                i += len;
                auto it = trie[node].children.find(ch);
                if (it == trie[node].children.end()) {
                    int next = trie.size();
                    trie[node].children.emplace(ch, next);
                    trie.emplace_back();
                    node = next;
                } else {
                    node = it->second;
                }
            }
            trie[node].word = w;
        }
        return trie;
    }

    static void search(vector<vector<string>>& board, const vector<string>& words,
                       const function<void(const string&, const vector<vector<int>>&)>& onFound) {
        static const int DR[4] = {1, -1, 0, 0}, DC[4] = {0, 0, 1, -1};
        int rows = board.size(), cols = rows ? board[0].size() : 0;
        vector<Node> trie = buildTrie(words);
        vector<vector<char>> visited(rows, vector<char>(cols, 0));
        vector<vector<int>> path;
        function<void(int, int, int)> dfs = [&](int r, int c, int parent) {
            const string& ch = board[r][c];
            auto it = trie[parent].children.find(ch);
            if (it == trie[parent].children.end()) return;
            int node = it->second;
            path.push_back({r, c});
            if (trie[node].word != -1) {
                onFound(words[trie[node].word], path);
                trie[node].word = -1;  // report each word once
            }
            visited[r][c] = 1;
            for (int d = 0; d < 4; d++) {
                int nr = r + DR[d], nc = c + DC[d];
                if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !visited[nr][nc]) dfs(nr, nc, node);
            }
            visited[r][c] = 0;
            path.pop_back();
            if (trie[node].children.empty() && trie[node].word == -1) trie[parent].children.erase(ch);  // prune
        };
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++) {
                if (trie[0].children.empty()) return;
                dfs(r, c, 0);
            }
    }

public:
    vector<string> findWords(vector<vector<string>>& board, vector<string>& words) {
        vector<string> found;
        search(board, words, [&](const string& w, const vector<vector<int>>&) { found.push_back(w); });
        sort(found.begin(), found.end());
        return found;
    }

    unordered_map<string, vector<vector<int>>> findWordsWithPaths(vector<vector<string>>& board, vector<string>& words) {
        unordered_map<string, vector<vector<int>>> found;
        search(board, words, [&](const string& w, const vector<vector<int>>& path) { found[w] = path; });
        return found;
    }
};
