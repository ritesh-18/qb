// 119 · Word Break
// L1/L2 wordBreak: ok[i] = "s[i..] can be split", checking only pieces up to the longest
//    word. O(n · maxLen²).
// L3 wordBreakAll: memoised enumeration that only steps to positions where ok[j] holds,
//    so no work is wasted on dead ends; results sorted.

class Solution {
    static void prepare(const vector<string>& words, unordered_set<string>& dict, size_t& maxLen) {
        maxLen = 0;
        for (auto& w : words) {
            if (w.empty()) continue;  // the empty word never helps
            dict.insert(w);
            maxLen = max(maxLen, w.size());
        }
    }

    static vector<char> suffixTable(const string& s, const unordered_set<string>& dict, size_t maxLen) {
        size_t n = s.size();
        vector<char> ok(n + 1, 0);
        ok[n] = 1;
        for (size_t i = n; i-- > 0;) {
            size_t limit = min(n, i + maxLen);
            for (size_t j = i + 1; j <= limit; j++)
                if (ok[j] && dict.count(s.substr(i, j - i))) {
                    ok[i] = 1;
                    break;
                }
        }
        return ok;
    }

public:
    bool wordBreak(string& s, vector<string>& words) {
        unordered_set<string> dict;
        size_t maxLen;
        prepare(words, dict, maxLen);
        return suffixTable(s, dict, maxLen)[0];
    }

    vector<string> wordBreakAll(string& s, vector<string>& words) {
        unordered_set<string> dict;
        size_t maxLen;
        prepare(words, dict, maxLen);
        vector<char> ok = suffixTable(s, dict, maxLen);
        if (!ok[0]) return {};
        if (s.empty()) return {""};
        size_t n = s.size();
        vector<optional<vector<string>>> memo(n + 1);
        function<const vector<string>&(size_t)> build = [&](size_t i) -> const vector<string>& {
            if (memo[i]) return *memo[i];
            vector<string> out;
            if (i == n) {
                out.push_back("");
            } else {
                size_t limit = min(n, i + maxLen);
                for (size_t j = i + 1; j <= limit; j++) {
                    if (!ok[j]) continue;
                    string word = s.substr(i, j - i);
                    if (!dict.count(word)) continue;
                    for (auto& rest : build(j)) out.push_back(rest.empty() ? word : word + " " + rest);
                }
            }
            memo[i] = move(out);
            return *memo[i];
        };
        vector<string> result = build(0);
        sort(result.begin(), result.end());
        return result;
    }
};
