// 126 · Interleaving String
// L1/L2 isInterleave: dp[j] = "s1[..i] and s2[..j] interleave into s3[..i+j]", one
//    rolling row. O(m · n) time, O(n) space.
// L3 interleaveMask: suffix table, then walk forward preferring s1. countInterleavings:
//    the same DP counting ways, mod 1e9+7.

class Solution {
    static constexpr int MOD = 1'000'000'007;

public:
    bool isInterleave(string& s1, string& s2, string& s3) {
        size_t m = s1.size(), n = s2.size();
        if (m + n != s3.size()) return false;
        vector<char> dp(n + 1, 0);
        dp[0] = 1;
        for (size_t j = 1; j <= n; j++) dp[j] = dp[j - 1] && s2[j - 1] == s3[j - 1];
        for (size_t i = 1; i <= m; i++) {
            char c1 = s1[i - 1];
            dp[0] = dp[0] && c1 == s3[i - 1];
            for (size_t j = 1; j <= n; j++) {
                char c3 = s3[i + j - 1];
                dp[j] = (dp[j] && c1 == c3) || (dp[j - 1] && s2[j - 1] == c3);
            }
        }
        return dp[n];
    }

    optional<string> interleaveMask(string& s1, string& s2, string& s3) {
        size_t m = s1.size(), n = s2.size(), w = n + 1;
        if (m + n != s3.size()) return nullopt;
        // ok[i][j] = "s1[i..] and s2[j..] interleave into s3[i+j..]".
        vector<char> ok((m + 1) * w, 0);
        ok[m * w + n] = 1;
        for (size_t i = m + 1; i-- > 0;)
            for (size_t j = n + 1; j-- > 0;) {
                if (i == m && j == n) continue;
                char c3 = s3[i + j];
                bool via1 = i < m && s1[i] == c3 && ok[(i + 1) * w + j];
                bool via2 = j < n && s2[j] == c3 && ok[i * w + j + 1];
                ok[i * w + j] = via1 || via2;
            }
        if (!ok[0]) return nullopt;
        string out;
        for (size_t i = 0, j = 0; i + j < m + n;) {
            if (i < m && s1[i] == s3[i + j] && ok[(i + 1) * w + j]) {
                out += '1';
                i++;
            } else {
                out += '2';
                j++;
            }
        }
        return out;
    }

    int countInterleavings(string& s1, string& s2, string& s3) {
        size_t m = s1.size(), n = s2.size();
        if (m + n != s3.size()) return 0;
        vector<int> ways(n + 1, 0);
        ways[0] = 1;
        for (size_t j = 1; j <= n; j++) ways[j] = s2[j - 1] == s3[j - 1] ? ways[j - 1] : 0;
        for (size_t i = 1; i <= m; i++) {
            char c1 = s1[i - 1];
            ways[0] = c1 == s3[i - 1] ? ways[0] : 0;
            for (size_t j = 1; j <= n; j++) {
                char c3 = s3[i + j - 1];
                int v = c1 == c3 ? ways[j] : 0;
                if (s2[j - 1] == c3) v = (v + ways[j - 1]) % MOD;
                ways[j] = v;
            }
        }
        return ways[n];
    }
};
