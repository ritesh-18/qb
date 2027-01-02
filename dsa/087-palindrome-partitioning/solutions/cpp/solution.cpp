// 087 · Palindrome Partitioning
// L1 partition: O(n²) palindrome table + backtracking, shortest first piece first.
// L2 minCut: expand around every centre; each palindrome s[l..r] offers cuts[r+1] = cuts[l] + 1.
//    O(n²) time, O(n) space.
// L3 minChangesKPalindromes: cost[i][j] = changes to make s[i..j] a palindrome, then a
//    partition DP over the number of parts. O(k · n²) time.

class Solution {
public:
    vector<vector<string>> partition(string& s) {
        int n = s.size();
        vector<vector<char>> isPal(n, vector<char>(n, 0));
        for (int i = n - 1; i >= 0; i--)
            for (int j = i; j < n; j++)
                isPal[i][j] = s[i] == s[j] && (j - i < 2 || isPal[i + 1][j - 1]);
        vector<vector<string>> out;
        vector<string> parts;
        function<void(int)> go = [&](int start) {
            if (start == n) {
                out.push_back(parts);
                return;
            }
            for (int end = start; end < n; end++) {
                if (!isPal[start][end]) continue;
                parts.push_back(s.substr(start, end - start + 1));
                go(end + 1);
                parts.pop_back();
            }
        };
        go(0);
        return out;
    }

    int minCut(string& s) {
        int n = s.size();
        if (n == 0) return 0;
        // cuts[i] = fewest cuts for the prefix of length i; cuts[0] = -1.
        vector<int> cuts(n + 1);
        for (int i = 0; i <= n; i++) cuts[i] = i - 1;
        for (int center = 0; center < n; center++) {
            for (int odd = 0; odd < 2; odd++) {
                int l = center, r = center + odd;
                while (l >= 0 && r < n && s[l] == s[r]) {
                    cuts[r + 1] = min(cuts[r + 1], cuts[l] + 1);
                    l--;
                    r++;
                }
            }
        }
        return cuts[n];
    }

    int minChangesKPalindromes(string& s, int k) {
        int n = s.size();
        if (k < 1 || k > n) throw invalid_argument("k must be an integer between 1 and n");
        vector<vector<int>> cost(n, vector<int>(n, 0));
        for (int len = 2; len <= n; len++)
            for (int i = 0; i + len - 1 < n; i++) {
                int j = i + len - 1;
                cost[i][j] = (s[i] != s[j]) + (len > 2 ? cost[i + 1][j - 1] : 0);
            }
        const int INF = INT_MAX / 2;
        // dp[j] = best cost to split the prefix of length j into p parts.
        vector<int> dp(n + 1, INF);
        for (int j = 1; j <= n; j++) dp[j] = cost[0][j - 1];
        for (int p = 2; p <= k; p++) {
            vector<int> next(n + 1, INF);
            for (int j = p; j <= n; j++)
                for (int i = p - 1; i < j; i++) next[j] = min(next[j], dp[i] + cost[i][j - 1]);
            dp = move(next);
        }
        return dp[n];
    }
};
