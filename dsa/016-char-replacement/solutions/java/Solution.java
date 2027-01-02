// L1/L2 characterReplacement: sliding window valid while (length - maxFreq) <= k; maxFreq never
//   decreases, so the window only slides or grows. O(n) time, O(1) space.
// L3 characterReplacementWindow: one exact window per target letter (26 passes), keeping the
//   leftmost longest, O(26n).
import java.util.*;

class Solution {
    private static void checkK(int k) {
        if (k < 0) throw new IllegalArgumentException("k must be a non-negative integer");
    }

    public int characterReplacement(String s, int k) {
        checkK(k);
        int[] count = new int[26];
        int left = 0, maxFreq = 0;
        for (int right = 0; right < s.length(); right++) {
            int c = s.charAt(right) - 'A';
            maxFreq = Math.max(maxFreq, ++count[c]);
            if (right - left + 1 - maxFreq > k) {
                count[s.charAt(left) - 'A']--;
                left++;
            }
        }
        return s.length() - left; // the final window size is the best size ever reached
    }

    public ReplacementWindow characterReplacementWindow(String s, int k) {
        checkK(k);
        if (s.isEmpty()) return null;
        int bestLen = 0, bestStart = 0;
        for (int t = 0; t < 26; t++) {
            int left = 0, others = 0; // others = characters in the window that aren't the target
            for (int right = 0; right < s.length(); right++) {
                if (s.charAt(right) - 'A' != t) others++;
                while (others > k) {
                    if (s.charAt(left) - 'A' != t) others--;
                    left++;
                }
                int len = right - left + 1;
                if (len > bestLen || (len == bestLen && left < bestStart)) {
                    bestLen = len;
                    bestStart = left;
                }
            }
        }
        // The most frequent letter in the window needs the fewest replacements.
        int[] count = new int[26];
        for (int i = bestStart; i < bestStart + bestLen; i++) count[s.charAt(i) - 'A']++;
        int letter = 0;
        for (int t = 1; t < 26; t++) if (count[t] > count[letter]) letter = t;
        return new ReplacementWindow(bestStart, bestLen, String.valueOf((char) ('A' + letter)));
    }
}
