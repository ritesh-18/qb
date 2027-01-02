// 103 · Word Ladder
// Pattern buckets ("h*t" holds "hot", "hit", ...): two words are neighbours exactly when
// they share a bucket, so word pairs are never compared directly.
// L1/L2 ladderLength: BFS, deleting each bucket once scanned. O(N · L²).
// L3 findLadders: BFS recording every shortest-path parent, then backtrack from the end
//    word and sort the ladders.

class Solution {
    using Buckets = unordered_map<string, vector<string>>;

    static Buckets buildBuckets(const unordered_set<string>& words, size_t len) {
        Buckets buckets;
        for (auto& w : words)
            for (size_t i = 0; i < len; i++) {
                string p = w;
                p[i] = '*';
                buckets[p].push_back(w);
            }
        return buckets;
    }

    static bool usableWords(const string& begin, const string& end, const vector<string>& wordList,
                            unordered_set<string>& dict) {
        if (end.size() != begin.size()) return false;
        for (auto& w : wordList)
            if (w.size() == begin.size()) dict.insert(w);
        if (!dict.count(end)) return false;
        dict.insert(begin);
        return true;
    }

public:
    int ladderLength(string& beginWord, string& endWord, vector<string>& wordList) {
        if (beginWord == endWord) return 1;
        unordered_set<string> dict;
        if (!usableWords(beginWord, endWord, wordList, dict)) return 0;
        size_t len = beginWord.size();
        Buckets buckets = buildBuckets(dict, len);
        unordered_set<string> seen = {beginWord};
        vector<string> frontier = {beginWord};
        for (int steps = 1; !frontier.empty(); steps++) {
            vector<string> next;
            for (auto& w : frontier)
                for (size_t i = 0; i < len; i++) {
                    string p = w;
                    p[i] = '*';
                    auto it = buckets.find(p);
                    if (it == buckets.end()) continue;
                    for (auto& v : it->second) {
                        if (v == endWord) return steps + 1;
                        if (seen.insert(v).second) next.push_back(v);
                    }
                    buckets.erase(it);  // every word here is now seen; never scan it again
                }
            frontier = move(next);
        }
        return 0;
    }

    vector<vector<string>> findLadders(string& beginWord, string& endWord, vector<string>& wordList) {
        if (beginWord == endWord) return {{beginWord}};
        unordered_set<string> dict;
        if (!usableWords(beginWord, endWord, wordList, dict)) return {};
        size_t len = beginWord.size();
        Buckets buckets = buildBuckets(dict, len);
        unordered_map<string, vector<string>> parents;
        unordered_map<string, int> depth = {{beginWord, 0}};
        vector<string> frontier = {beginWord};
        bool found = false;
        for (int d = 0; !frontier.empty() && !found; d++) {
            vector<string> next;
            for (auto& w : frontier)
                for (size_t i = 0; i < len; i++) {
                    string p = w;
                    p[i] = '*';
                    auto it = buckets.find(p);
                    if (it == buckets.end()) continue;
                    for (auto& v : it->second) {
                        auto dv = depth.find(v);
                        if (dv == depth.end()) {
                            depth[v] = d + 1;
                            parents[v] = {w};
                            next.push_back(v);
                            if (v == endWord) found = true;
                        } else if (dv->second == d + 1) {
                            parents[v].push_back(w);  // another shortest way into v
                        }
                    }
                }
            frontier = move(next);
        }
        if (!found) return {};
        vector<vector<string>> out;
        vector<string> path = {endWord};
        function<void(const string&)> walk = [&](const string& w) {
            if (w == beginWord) {
                out.emplace_back(path.rbegin(), path.rend());
                return;
            }
            for (auto& p : parents[w]) {
                path.push_back(p);
                walk(p);
                path.pop_back();
            }
        };
        walk(endWord);
        sort(out.begin(), out.end());
        return out;
    }
};
