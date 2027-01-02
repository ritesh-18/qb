// L1, L2: 1-D DP over s2 positions: dp[j] = "s1[..i] and s2[..j] interleave into s3[..i+j]":
//         O(m * n) time, O(n) space.
// L3: a suffix table ok[i][j] lets us rebuild the lexicographically-first mask ('1' preferred);
//     counting interleavings is the same 1-D DP with sums instead of ORs, mod 1e9+7.
import java.util.*;

class Solution {
    private static final int MOD = 1_000_000_007;

    public boolean isInterleave(String s1, String s2, String s3) {
        int m = s1.length(), n = s2.length();
        if (m + n != s3.length()) return false;
        boolean[] dp = new boolean[n + 1];
        dp[0] = true;
        for (int j = 1; j <= n; j++) dp[j] = dp[j - 1] && s2.charAt(j - 1) == s3.charAt(j - 1);
        for (int i = 1; i <= m; i++) {
            char c1 = s1.charAt(i - 1);
            dp[0] = dp[0] && c1 == s3.charAt(i - 1);
            for (int j = 1; j <= n; j++) {
                char c3 = s3.charAt(i + j - 1);
                dp[j] = (dp[j] && c1 == c3) || (dp[j - 1] && s2.charAt(j - 1) == c3);
            }
        }
        return dp[n];
    }

    public String interleaveMask(String s1, String s2, String s3) {
        int m = s1.length(), n = s2.length();
        if (m + n != s3.length()) return null;
        boolean[][] ok = new boolean[m + 1][n + 1]; // ok[i][j]: s1[i..] and s2[j..] interleave into s3[i+j..]
        ok[m][n] = true;
        for (int i = m; i >= 0; i--) {
            for (int j = n; j >= 0; j--) {
                if (i == m && j == n) continue;
                char c3 = s3.charAt(i + j);
                boolean via1 = i < m && s1.charAt(i) == c3 && ok[i + 1][j];
                boolean via2 = j < n && s2.charAt(j) == c3 && ok[i][j + 1];
                ok[i][j] = via1 || via2;
            }
        }
        if (!ok[0][0]) return null;
        StringBuilder out = new StringBuilder();
        int i = 0, j = 0;
        while (i + j < m + n) {
            char c3 = s3.charAt(i + j);
            if (i < m && s1.charAt(i) == c3 && ok[i + 1][j]) {
                out.append('1');
                i++;
            } else {
                out.append('2');
                j++;
            }
        }
        return out.toString();
    }

    public int countInterleavings(String s1, String s2, String s3) {
        int m = s1.length(), n = s2.length();
        if (m + n != s3.length()) return 0;
        int[] ways = new int[n + 1];
        ways[0] = 1;
        for (int j = 1; j <= n; j++) ways[j] = s2.charAt(j - 1) == s3.charAt(j - 1) ? ways[j - 1] : 0;
        for (int i = 1; i <= m; i++) {
            char c1 = s1.charAt(i - 1);
            ways[0] = c1 == s3.charAt(i - 1) ? ways[0] : 0;
            for (int j = 1; j <= n; j++) {
                char c3 = s3.charAt(i + j - 1);
                long v = c1 == c3 ? ways[j] : 0;
                if (s2.charAt(j - 1) == c3) v += ways[j - 1];
                ways[j] = (int) (v % MOD);
            }
        }
        return ways[n];
    }
}
