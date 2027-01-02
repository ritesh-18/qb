// L1: Levenshtein DP with two rolling rows over the shorter string: O(m * n) time, O(min(m, n)) space.
// L2: banded DP: only cells with |i - j| <= k can stay within k, values capped at k + 1, and an
//     early exit when a whole row exceeds k: O(m * k) time, O(k) space.
// (L3, editScript, is TypeScript-only for now.)
import java.util.*;

class Solution {
    public int minDistance(String a, String b) {
        if (b.length() > a.length()) { String t = a; a = b; b = t; } // distance is symmetric
        int n = b.length();
        int[] prev = new int[n + 1], cur = new int[n + 1];
        for (int j = 0; j <= n; j++) prev[j] = j;
        for (int i = 1; i <= a.length(); i++) {
            cur[0] = i;
            char ca = a.charAt(i - 1);
            for (int j = 1; j <= n; j++) {
                if (ca == b.charAt(j - 1)) cur[j] = prev[j - 1];
                else cur[j] = 1 + Math.min(prev[j - 1], Math.min(prev[j], cur[j - 1])); // replace, delete, insert
            }
            int[] t = prev; prev = cur; cur = t;
        }
        return prev[n];
    }

    public boolean withinDistance(String a, String b, int k) {
        if (k < 0) throw new IllegalArgumentException("k must be a non-negative integer");
        int m = a.length(), n = b.length();
        if (Math.abs(m - n) > k) return false;
        int width = 2 * k + 1;
        int cap = k + 1; // any value above k is as good as "too far"
        int[] prev = new int[width], cur = new int[width]; // slot d holds column j = i + d - k
        Arrays.fill(prev, cap);
        for (int d = k; d < width && d - k <= n; d++) prev[d] = d - k; // D(0, j) = j
        for (int i = 1; i <= m; i++) {
            Arrays.fill(cur, cap);
            int rowMin = cap;
            char ca = a.charAt(i - 1);
            for (int d = 0; d < width; d++) {
                int j = i + d - k;
                if (j < 0) continue;
                if (j > n) break;
                int v;
                if (j == 0) {
                    v = i;
                } else {
                    int diag = prev[d]; // D(i-1, j-1)
                    v = ca == b.charAt(j - 1) ? diag : 1 + diag;
                    if (d + 1 < width) v = Math.min(v, 1 + prev[d + 1]); // D(i-1, j): delete
                    if (d > 0) v = Math.min(v, 1 + cur[d - 1]);          // D(i, j-1): insert
                }
                v = Math.min(v, cap);
                cur[d] = v;
                rowMin = Math.min(rowMin, v);
            }
            if (rowMin > k) return false; // every path already costs more than k
            int[] t = prev; prev = cur; cur = t;
        }
        return prev[n - m + k] <= k;
    }
}
