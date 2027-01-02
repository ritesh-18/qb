// 108 · Alien Dictionary
// Build the "comes before" graph from adjacent word pairs only (first differing letter),
// then topologically sort the letters with Kahn's algorithm. O(total characters + 26²).
// L3 alienOrderDetails: always take the smallest ready letter; the order is unique exactly
//    when there is never more than one letter ready.

class Solution {
    struct Graph {
        array<bool, 26> present{};
        array<array<bool, 26>, 26> adj{};  // adj[x][y]: x comes before y
        array<int, 26> indegree{};
    };

    // Returns false when a word is followed by its own strict prefix.
    static bool buildGraph(const vector<string>& words, Graph& g) {
        for (auto& w : words)
            for (char ch : w) {
                if (ch < 'a' || ch > 'z') throw invalid_argument("words may contain only a-z");
                g.present[ch - 'a'] = true;
            }
        for (size_t i = 0; i + 1 < words.size(); i++) {
            const string &a = words[i], &b = words[i + 1];
            size_t len = min(a.size(), b.size()), j = 0;
            while (j < len && a[j] == b[j]) j++;
            if (j == len) {
                if (a.size() > b.size()) return false;  // "abc" before "ab" fits no order
                continue;
            }
            int x = a[j] - 'a', y = b[j] - 'a';
            if (!g.adj[x][y]) {
                g.adj[x][y] = true;
                g.indegree[y]++;
            }
        }
        return true;
    }

    static int countPresent(const Graph& g) { return count(g.present.begin(), g.present.end(), true); }

public:
    string alienOrder(vector<string>& words) {
        Graph g;
        if (!buildGraph(words, g)) return "";
        vector<int> queue;
        for (int c = 0; c < 26; c++)
            if (g.present[c] && g.indegree[c] == 0) queue.push_back(c);
        string out;
        for (size_t qi = 0; qi < queue.size(); qi++) {
            int c = queue[qi];
            out += char('a' + c);
            for (int d = 0; d < 26; d++)
                if (g.adj[c][d] && --g.indegree[d] == 0) queue.push_back(d);
        }
        return (int)out.size() == countPresent(g) ? out : "";  // fewer letters means a cycle
    }

    AlienOrderDetailsResult alienOrderDetails(vector<string>& words) {
        Graph g;
        if (!buildGraph(words, g)) return {"", false};
        set<int> ready;  // ordered: begin() is the smallest ready letter
        for (int c = 0; c < 26; c++)
            if (g.present[c] && g.indegree[c] == 0) ready.insert(c);
        string out;
        bool unique = true;
        while (!ready.empty()) {
            if (ready.size() > 1) unique = false;  // two letters could go next
            int c = *ready.begin();
            ready.erase(ready.begin());
            out += char('a' + c);
            for (int d = 0; d < 26; d++)
                if (g.adj[c][d] && --g.indegree[d] == 0) ready.insert(d);
        }
        if ((int)out.size() != countPresent(g)) return {"", false};
        return {out, unique};
    }
};
