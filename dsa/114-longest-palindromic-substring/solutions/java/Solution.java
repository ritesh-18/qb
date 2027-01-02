// L1, L2: expand around each of the 2n - 1 centres: O(n^2) time, O(1) extra space.
// L3: interval DP dp[i][j] = longest palindromic subsequence of s[i..j] (O(n^2)), then rebuild one
//     answer by walking the table from both ends.
import java.util.*;

class Solution {
    public String longestPalindrome(String s) {
        int n = s.length();
        int bestStart = 0, bestLen = n > 0 ? 1 : 0;
        for (int c = 0; c < 2 * n - 1; c++) {
            int lo = c / 2, hi = lo + (c % 2); // odd centres on a character, even between two
            while (lo >= 0 && hi < n && s.charAt(lo) == s.charAt(hi)) {
                lo--;
                hi++;
            }
            int len = hi - lo - 1; // the loop stopped one step past each end
            if (len > bestLen) {
                bestLen = len;
                bestStart = lo + 1;
            }
        }
        return s.substring(bestStart, bestStart + bestLen);
    }

    public String longestPalindromicSubsequence(String s) {
        int n = s.length();
        if (n == 0) return "";
        int[][] dp = new int[n][n];
        for (int i = n - 1; i >= 0; i--) {
            dp[i][i] = 1;
            for (int j = i + 1; j < n; j++) {
                if (s.charAt(i) == s.charAt(j)) dp[i][j] = (i + 1 <= j - 1 ? dp[i + 1][j - 1] : 0) + 2;
                else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j - 1]);
            }
        }
        StringBuilder left = new StringBuilder();
        String middle = "";
        int i = 0, j = n - 1;
        while (i <= j) {
            if (i == j) {
                middle = String.valueOf(s.charAt(i));
                break;
            }
            if (s.charAt(i) == s.charAt(j)) {
                left.append(s.charAt(i));
                i++;
                j--;
            } else if (dp[i + 1][j] >= dp[i][j - 1]) {
                i++;
            } else {
                j--;
            }
        }
        return left + middle + new StringBuilder(left).reverse();
    }
}
