// All levels: a fixed window of size |p| slides over s; diff[c] = count in p - count in window,
// and `wrong` counts characters with diff != 0. The window is an anagram when wrong == 0.
// O(n + m) time, O(alphabet) space.
import java.util.*;

class Solution {
    public boolean checkInclusion(String s1, String s2) {
        return scan(s2, s1, true).size() > 0;
    }

    public int[] findAnagrams(String s, String p) {
        if (p.isEmpty()) { // every position (including the end) matches the empty pattern
            int[] all = new int[s.length() + 1];
            for (int i = 0; i <= s.length(); i++) all[i] = i;
            return all;
        }
        return scan(s, p, false).stream().mapToInt(Integer::intValue).toArray();
    }

    /** Start indices of anagrams of p in s; stops at the first one when firstOnly. */
    private static List<Integer> scan(String s, String p, boolean firstOnly) {
        List<Integer> out = new ArrayList<>();
        int m = p.length(), n = s.length();
        if (m > n) return out;
        int[] diff = new int[65536];
        int[] wrong = { 0 };
        for (int i = 0; i < m; i++) {
            bump(diff, wrong, p.charAt(i), 1);
            bump(diff, wrong, s.charAt(i), -1);
        }
        if (wrong[0] == 0) {
            out.add(0);
            if (firstOnly) return out;
        }
        for (int right = m; right < n; right++) {
            bump(diff, wrong, s.charAt(right), -1);    // enters the window
            bump(diff, wrong, s.charAt(right - m), 1); // leaves the window
            if (wrong[0] == 0) {
                out.add(right - m + 1);
                if (firstOnly) return out;
            }
        }
        return out;
    }

    private static void bump(int[] diff, int[] wrong, char c, int delta) {
        int before = diff[c];
        diff[c] += delta;
        if (before == 0) wrong[0]++;
        else if (diff[c] == 0) wrong[0]--;
    }
}
