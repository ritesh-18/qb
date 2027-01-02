// Valid Palindrome.
// L1 isPalindrome: two pointers skipping non-alphanumerics, case-insensitive. O(n) time, O(1) space.
// L2 validPalindromeWithOneDeletion: at the first mismatch try skipping either side once. O(n).
// L3 minDeletionsToPalindrome: n - longest palindromic subsequence, with a rolling 1-D DP.
//    O(n^2) time, O(n) space. isKPalindrome compares that to k.

namespace {

bool isAlnum(char c) { return (c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z'); }
char toLower(char c) { return c >= 'A' && c <= 'Z' ? c + 32 : c; }

bool isPalindromeRange(const string& s, int i, int j) {
    while (i < j)
        if (s[i++] != s[j--]) return false;
    return true;
}

}  // namespace

class Solution {
public:
    bool isPalindrome(string& s) {
        int i = 0, j = (int)s.size() - 1;
        while (i < j) {
            if (!isAlnum(s[i])) { i++; continue; }
            if (!isAlnum(s[j])) { j--; continue; }
            if (toLower(s[i]) != toLower(s[j])) return false;
            i++;
            j--;
        }
        return true;
    }

    bool validPalindromeWithOneDeletion(string& s) {
        int i = 0, j = (int)s.size() - 1;
        while (i < j) {
            if (s[i] != s[j]) return isPalindromeRange(s, i + 1, j) || isPalindromeRange(s, i, j - 1);
            i++;
            j--;
        }
        return true;
    }

    int minDeletionsToPalindrome(string& s) {
        int n = s.size();
        if (n == 0) return 0;
        vector<int> dp(n);  // dp[j] = LPS(s[i..j]) for the current i
        for (int i = n - 1; i >= 0; i--) {
            dp[i] = 1;
            int diag = 0;  // LPS(s[i+1..j-1]) from the previous row
            for (int j = i + 1; j < n; j++) {
                int old = dp[j];  // LPS(s[i+1..j])
                dp[j] = s[i] == s[j] ? diag + 2 : max(old, dp[j - 1]);
                diag = old;
            }
        }
        return n - dp[n - 1];
    }

    bool isKPalindrome(string& s, int k) {
        if (k < 0) throw invalid_argument("k must be a non-negative integer");
        return minDeletionsToPalindrome(s) <= k;
    }
};
