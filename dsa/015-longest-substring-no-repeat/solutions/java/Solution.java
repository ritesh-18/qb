// L1/L2 lengthOfLongestSubstring, longestUniqueSubstring: sliding window with the last index of each
//   UTF-16 code unit; jump left past the previous copy. O(n) time.
// L3 longestWithAtMostKDistinct: window with a count map; shrink while more than k distinct. O(n).
import java.util.*;

class Solution {
    /** [start, length] of the leftmost longest window with no repeated code unit. */
    private static int[] longestUniqueWindow(String s) {
        int[] lastSeen = new int[65536];
        Arrays.fill(lastSeen, -1);
        int left = 0, bestStart = 0, bestLen = 0;
        for (int right = 0; right < s.length(); right++) {
            char c = s.charAt(right);
            if (lastSeen[c] >= left) left = lastSeen[c] + 1; // never move left backwards
            lastSeen[c] = right;
            if (right - left + 1 > bestLen) {
                bestLen = right - left + 1;
                bestStart = left;
            }
        }
        return new int[] { bestStart, bestLen };
    }

    public int lengthOfLongestSubstring(String s) {
        return longestUniqueWindow(s)[1];
    }

    public String longestUniqueSubstring(String s) {
        int[] w = longestUniqueWindow(s);
        return s.substring(w[0], w[0] + w[1]);
    }

    public int longestWithAtMostKDistinct(String s, int k) {
        if (k < 0) throw new IllegalArgumentException("k must be a non-negative integer");
        if (k == 0) return 0;
        Map<Character, Integer> count = new HashMap<>();
        int left = 0, best = 0;
        for (int right = 0; right < s.length(); right++) {
            count.merge(s.charAt(right), 1, Integer::sum);
            while (count.size() > k) {
                char d = s.charAt(left++);
                if (count.merge(d, -1, Integer::sum) == 0) count.remove(d);
            }
            best = Math.max(best, right - left + 1);
        }
        return best;
    }
}
