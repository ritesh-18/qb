// 114 · Longest Palindromic Substring
// L1/L2 longestPalindrome: expand around all 2n - 1 centres. O(n²) time, O(1) space.
// L3 longestPalindromicSubsequence: interval DP dp[i][j] = LPS length of s[i..j], then
//    walk the table from the outside in to rebuild one subsequence. O(n²).

class Solution {
public:
    string longestPalindrome(string& s) {
        int n = s.size(), bestStart = 0, bestLen = n > 0 ? 1 : 0;
        auto expand = [&](int lo, int hi) {
            while (lo >= 0 && hi < n && s[lo] == s[hi]) {
                lo--;
                hi++;
            }
            int len = hi - lo - 1;  // the loop stopped one step past each end
            if (len > bestLen) {
                bestLen = len;
                bestStart = lo + 1;
            }
        };
        for (int i = 0; i < n; i++) {
            expand(i, i);      // odd length
            expand(i, i + 1);  // even length
        }
        return s.substr(bestStart, bestLen);
    }

    string longestPalindromicSubsequence(string& s) {
        int n = s.size();
        if (n == 0) return "";
        vector<int> dp((size_t)n * n, 0);
        auto at = [&](int i, int j) -> int& { return dp[(size_t)i * n + j]; };
        for (int i = n - 1; i >= 0; i--) {
            at(i, i) = 1;
            for (int j = i + 1; j < n; j++)
                at(i, j) = s[i] == s[j] ? (i + 1 <= j - 1 ? at(i + 1, j - 1) : 0) + 2
                                        : max(at(i + 1, j), at(i, j - 1));
        }
        string left, middle;
        int i = 0, j = n - 1;
        while (i <= j) {
            if (i == j) {
                middle = s[i];
                break;
            }
            if (s[i] == s[j]) {
                left += s[i];
                i++;
                j--;
            } else if (at(i + 1, j) >= at(i, j - 1)) {
                i++;
            } else {
                j--;
            }
        }
        return left + middle + string(left.rbegin(), left.rend());
    }
};
