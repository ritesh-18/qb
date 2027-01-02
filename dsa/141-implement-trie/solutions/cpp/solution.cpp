// 141 · Implement Trie (Prefix Tree)
// Each node counts the words passing through it (`pass`) and ending at it (`end`), so
// counts, prefix counts and erase are all O(word length). Children are kept in an ordered
// map keyed by one character (a UTF-8 code point), so suggest() walks them alphabetically.
// suggest: DFS that stops after k words. matchPattern: DFS where '.' tries every child.

class Trie {
    struct Node {
        map<string, int> children;  // character -> node index
        int pass = 0, end = 0;
    };
    vector<Node> nodes = vector<Node>(1);  // nodes[0] is the root

    // Splits a UTF-8 string into characters (code points).
    static vector<string> chars(const string& s) {
        vector<string> out;
        for (size_t i = 0; i < s.size();) {
            unsigned char c = s[i];
            size_t len = c < 0x80 ? 1 : c < 0xE0 ? 2 : c < 0xF0 ? 3 : 4;
            out.push_back(s.substr(i, len));
            i += len;
        }
        return out;
    }

    int walk(const string& s) const {
        int node = 0;
        for (auto& ch : chars(s)) {
            auto it = nodes[node].children.find(ch);
            if (it == nodes[node].children.end()) return -1;
            node = it->second;
        }
        return node;
    }

public:
    Trie() {}

    void insert(string& word) {
        int node = 0;
        nodes[0].pass++;
        for (auto& ch : chars(word)) {
            auto it = nodes[node].children.find(ch);
            int next;
            if (it == nodes[node].children.end()) {
                next = nodes.size();
                nodes.emplace_back();
                nodes[node].children.emplace(ch, next);
            } else {
                next = it->second;
            }
            nodes[next].pass++;
            node = next;
        }
        nodes[node].end++;
    }

    bool search(string& word) { return countWordsEqualTo(word) > 0; }

    bool startsWith(string& prefix) { return countWordsStartingWith(prefix) > 0; }

    int size() { return nodes[0].pass; }

    int countWordsEqualTo(string& word) {
        int node = walk(word);
        return node == -1 ? 0 : nodes[node].end;
    }

    int countWordsStartingWith(string& prefix) {
        int node = walk(prefix);
        return node == -1 ? 0 : nodes[node].pass;
    }

    bool erase(string& word) {
        if (countWordsEqualTo(word) == 0) return false;
        int node = 0;
        nodes[0].pass--;
        for (auto& ch : chars(word)) {
            int next = nodes[node].children[ch];
            if (--nodes[next].pass == 0) {  // nothing else uses this branch: cut it off
                nodes[node].children.erase(ch);
                return true;
            }
            node = next;
        }
        nodes[node].end--;
        return true;
    }

    vector<string> suggest(string& prefix, int k) {
        vector<string> out;
        int start = walk(prefix);
        if (start == -1 || k <= 0) return out;
        string path = prefix;
        function<void(int)> dfs = [&](int node) {
            if ((int)out.size() >= k) return;
            if (nodes[node].end > 0) out.push_back(path);
            for (auto& [ch, child] : nodes[node].children) {
                if ((int)out.size() >= k) return;
                path += ch;
                dfs(child);
                path.resize(path.size() - ch.size());
            }
        };
        dfs(start);
        return out;
    }

    bool matchPattern(string& pattern) {
        vector<string> cs = chars(pattern);
        function<bool(int, size_t)> dfs = [&](int node, size_t i) -> bool {
            if (i == cs.size()) return nodes[node].end > 0;
            if (cs[i] == ".") {
                for (auto& [_, child] : nodes[node].children)
                    if (dfs(child, i + 1)) return true;
                return false;
            }
            auto it = nodes[node].children.find(cs[i]);
            return it != nodes[node].children.end() && dfs(it->second, i + 1);
        };
        return dfs(0, 0);
    }
};
