// L1/L2 minWindow: sliding window; need[c] = copies of c still needed (negative = spare) and
//   `missing` = total still needed. Expand right, shrink left over spares. O(|s| + |t|).
// L3 minWindowSubsequence: scan forward until t is matched as a subsequence (fixes the end), then
//   backward to find the latest start; restart from start + 1. O(|s| * |t|).
import java.util.*;

class Solution {
    public String minWindow(String s, String t) {
        if (t.isEmpty() || t.length() > s.length()) return "";
        int[] need = new int[65536];
        for (int i = 0; i < t.length(); i++) need[t.charAt(i)]++;
        int missing = t.length(), left = 0, bestStart = 0, bestLen = Integer.MAX_VALUE;
        for (int right = 0; right < s.length(); right++) {
            char c = s.charAt(right);
            if (need[c] > 0) missing--;
            need[c]--;
            if (missing > 0) continue;
            while (need[s.charAt(left)] < 0) need[s.charAt(left++)]++; // drop spare copies
            if (right - left + 1 < bestLen) {
                bestLen = right - left + 1;
                bestStart = left;
            }
            // Give up the leftmost required character and look for the next window.
            need[s.charAt(left++)]++;
            missing++;
        }
        return bestLen == Integer.MAX_VALUE ? "" : s.substring(bestStart, bestStart + bestLen);
    }

    public String minWindowSubsequence(String s, String t) {
        int n = s.length(), m = t.length();
        if (m == 0) return "";
        int bestStart = -1, bestLen = Integer.MAX_VALUE;
        int i = 0;
        while (i < n) {
            int j = 0;
            for (; i < n; i++) {
                if (s.charAt(i) == t.charAt(j) && ++j == m) break;
            }
            if (j < m) break; // no more matches to the right
            int end = i;
            j = m - 1;
            for (; i >= 0; i--) {
                if (s.charAt(i) == t.charAt(j) && --j < 0) break;
            }
            int start = i;
            if (end - start + 1 < bestLen) {
                bestLen = end - start + 1;
                bestStart = start;
            }
            i = start + 1;
        }
        return bestStart == -1 ? "" : s.substring(bestStart, bestStart + bestLen);
    }
}
