// L1 isPalindrome: two pointers skipping non-alphanumeric ASCII, O(n) time, O(1) space.
// L2 validPalindromeWithOneDeletion: walk inwards; at the first mismatch try skipping either side, O(n).
// L3 minDeletionsToPalindrome / isKPalindrome: n - longest palindromic subsequence, rolling-row DP,
//   O(n^2) time, O(n) space.
import java.util.*;

class Solution {
    private static boolean isAlnum(char c) {
        return (c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z');
    }

    private static char toLower(char c) {
        return c >= 'A' && c <= 'Z' ? (char) (c + 32) : c;
    }

    public boolean isPalindrome(String s) {
        int i = 0, j = s.length() - 1;
        while (i < j) {
            char a = s.charAt(i), b = s.charAt(j);
            if (!isAlnum(a)) { i++; continue; }
            if (!isAlnum(b)) { j--; continue; }
            if (toLower(a) != toLower(b)) return false;
            i++;
            j--;
        }
        return true;
    }

    private static boolean isPalindromeRange(String s, int i, int j) {
        while (i < j) if (s.charAt(i++) != s.charAt(j--)) return false;
        return true;
    }

    public boolean validPalindromeWithOneDeletion(String s) {
        int i = 0, j = s.length() - 1;
        while (i < j) {
            if (s.charAt(i) != s.charAt(j))
                return isPalindromeRange(s, i + 1, j) || isPalindromeRange(s, i, j - 1);
            i++;
            j--;
        }
        return true;
    }

    public int minDeletionsToPalindrome(String s) {
        int n = s.length();
        if (n == 0) return 0;
        int[] dp = new int[n]; // dp[j] = LPS(s[i..j]) for the current i
        for (int i = n - 1; i >= 0; i--) {
            dp[i] = 1;
            int diag = 0; // LPS(s[i+1..j-1]) from the previous row
            for (int j = i + 1; j < n; j++) {
                int old = dp[j]; // LPS(s[i+1..j])
                dp[j] = s.charAt(i) == s.charAt(j) ? diag + 2 : Math.max(old, dp[j - 1]);
                diag = old;
            }
        }
        return n - dp[n - 1];
    }

    public boolean isKPalindrome(String s, int k) {
        if (k < 0) throw new IllegalArgumentException("k must be a non-negative integer");
        return minDeletionsToPalindrome(s) <= k;
    }
}
