// L1: precompute isPal[i][j] in O(n^2), then backtrack over palindromic prefixes: O(n * 2^n) output.
// L2: minimum cuts by expanding around every centre and relaxing cuts[r + 1] from cuts[l]:
//     O(n^2) time, O(n) space.
// L3: cost[i][j] = changes to make s[i..j] a palindrome (O(n^2)), then a DP over the number of
//     parts: O(k * n^2) time.
import java.util.*;

class Solution {
    public String[][] partition(String s) {
        int n = s.length();
        boolean[][] isPal = new boolean[n][n];
        for (int i = n - 1; i >= 0; i--) {
            for (int j = i; j < n; j++) {
                isPal[i][j] = s.charAt(i) == s.charAt(j) && (j - i < 2 || isPal[i + 1][j - 1]);
            }
        }
        List<String[]> out = new ArrayList<>();
        split(s, 0, isPal, new ArrayList<>(), out);
        return out.toArray(new String[0][]);
    }

    private static void split(String s, int start, boolean[][] isPal, List<String> parts, List<String[]> out) {
        if (start == s.length()) {
            out.add(parts.toArray(new String[0]));
            return;
        }
        for (int end = start; end < s.length(); end++) {
            if (!isPal[start][end]) continue;
            parts.add(s.substring(start, end + 1));
            split(s, end + 1, isPal, parts, out);
            parts.remove(parts.size() - 1);
        }
    }

    public int minCut(String s) {
        int n = s.length();
        if (n == 0) return 0;
        int[] cuts = new int[n + 1]; // cuts[i] = min cuts for the prefix of length i
        for (int i = 0; i <= n; i++) cuts[i] = i - 1;
        for (int center = 0; center < n; center++) {
            for (int odd = 0; odd < 2; odd++) {
                int l = center, r = center + odd;
                while (l >= 0 && r < n && s.charAt(l) == s.charAt(r)) {
                    cuts[r + 1] = Math.min(cuts[r + 1], cuts[l] + 1);
                    l--;
                    r++;
                }
            }
        }
        return cuts[n];
    }

    public int minChangesKPalindromes(String s, int k) {
        int n = s.length();
        if (k < 1 || k > n) throw new IllegalArgumentException("k must be an integer between 1 and " + n);
        int[][] cost = new int[n][n];
        for (int len = 2; len <= n; len++) {
            for (int i = 0; i + len - 1 < n; i++) {
                int j = i + len - 1;
                cost[i][j] = (s.charAt(i) == s.charAt(j) ? 0 : 1) + (len > 2 ? cost[i + 1][j - 1] : 0);
            }
        }
        final int INF = Integer.MAX_VALUE / 2;
        int[] dp = new int[n + 1]; // dp[j] = min changes splitting the first j chars into p parts
        Arrays.fill(dp, INF);
        for (int j = 1; j <= n; j++) dp[j] = cost[0][j - 1];
        for (int p = 2; p <= k; p++) {
            int[] next = new int[n + 1];
            Arrays.fill(next, INF);
            for (int j = p; j <= n; j++) {
                for (int i = p - 1; i < j; i++) next[j] = Math.min(next[j], dp[i] + cost[i][j - 1]);
            }
            dp = next;
        }
        return dp[n];
    }
}
