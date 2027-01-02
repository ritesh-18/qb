// 122 · Longest Common Subsequence
// L1/L2 lcsLength: classic DP with two rolling rows over the shorter string.
//    O(m · n) time, O(min(m, n)) space.
// L3 lcsString / diffLines: full suffix table t[i][j] = LCS of a[i..] and b[j..], then a
//    greedy forward walk (prefer deleting from a on ties). O(m · n).

class Solution {
    template <class Seq>
    static vector<int> suffixTable(const Seq& a, const Seq& b) {
        size_t m = a.size(), n = b.size(), w = n + 1;
        vector<int> t((m + 1) * w, 0);
        for (size_t i = m; i-- > 0;)
            for (size_t j = n; j-- > 0;)
                t[i * w + j] = a[i] == b[j] ? t[(i + 1) * w + j + 1] + 1 : max(t[(i + 1) * w + j], t[i * w + j + 1]);
        return t;
    }

public:
    int lcsLength(string& a, string& b) {
        const string& longer = a.size() >= b.size() ? a : b;
        const string& shorter = a.size() >= b.size() ? b : a;
        size_t n = shorter.size();
        if (n == 0) return 0;
        vector<int> prev(n + 1, 0), cur(n + 1, 0);
        for (char ca : longer) {
            for (size_t j = 1; j <= n; j++)
                cur[j] = ca == shorter[j - 1] ? prev[j - 1] + 1 : max(prev[j], cur[j - 1]);
            swap(prev, cur);
        }
        return prev[n];
    }

    string lcsString(string& a, string& b) {
        vector<int> t = suffixTable(a, b);
        size_t w = b.size() + 1, i = 0, j = 0;
        string out;
        while (i < a.size() && j < b.size()) {
            if (a[i] == b[j]) {
                out += a[i];
                i++;
                j++;
            } else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) {
                i++;
            } else {
                j++;
            }
        }
        return out;
    }

    vector<DiffLinesResult> diffLines(vector<string>& a, vector<string>& b) {
        vector<int> t = suffixTable(a, b);
        size_t w = b.size() + 1, i = 0, j = 0;
        vector<DiffLinesResult> ops;
        while (i < a.size() && j < b.size()) {
            if (a[i] == b[j]) {
                ops.push_back({"keep", a[i]});
                i++;
                j++;
            } else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) {
                ops.push_back({"delete", a[i++]});
            } else {
                ops.push_back({"insert", b[j++]});
            }
        }
        while (i < a.size()) ops.push_back({"delete", a[i++]});
        while (j < b.size()) ops.push_back({"insert", b[j++]});
        return ops;
    }
};
