// 144 · KMP Pattern Search
// prefixFunction: pi[i] = longest proper prefix of s[0..i] that is also its suffix. O(n).
// findAll: scan the text keeping the matched length k, falling back through pi on a
//    mismatch; overlapping matches are kept. O(n + m).
// L3 StreamMatcher: the same automaton fed one character at a time, O(1) amortized per push.

class Solution {
public:
    vector<int> findAll(string& text, string& pattern) {
        size_t m = pattern.size();
        vector<int> out;
        if (m == 0 || m > text.size()) return out;
        vector<int> pi = prefixFunction(pattern);
        size_t k = 0;  // characters of the pattern matched so far
        for (size_t i = 0; i < text.size(); i++) {
            while (k > 0 && text[i] != pattern[k]) k = pi[k - 1];
            if (text[i] == pattern[k]) k++;
            if (k == m) {
                out.push_back(i - m + 1);
                k = pi[k - 1];  // keep going: matches may overlap
            }
        }
        return out;
    }

    vector<int> prefixFunction(string& s) {
        vector<int> pi(s.size(), 0);
        int k = 0;
        for (size_t i = 1; i < s.size(); i++) {
            while (k > 0 && s[i] != s[k]) k = pi[k - 1];
            if (s[i] == s[k]) k++;
            pi[i] = k;
        }
        return pi;
    }
};

class StreamMatcher {
    string pattern;
    vector<int> pi;
    int k = 0, matches = 0;

public:
    StreamMatcher(string& p) {
        if (p.empty()) throw invalid_argument("pattern must not be empty");
        pattern = p;
        pi = Solution().prefixFunction(p);
    }

    bool push(string& ch) {
        if (ch.size() != 1) throw invalid_argument("push takes exactly one character");
        char c = ch[0];
        while (k > 0 && c != pattern[k]) k = pi[k - 1];
        if (c == pattern[k]) k++;
        if (k == (int)pattern.size()) {
            matches++;
            k = pi[k - 1];
            return true;
        }
        return false;
    }

    int count() { return matches; }

    void reset() {
        k = 0;
        matches = 0;
    }
};
