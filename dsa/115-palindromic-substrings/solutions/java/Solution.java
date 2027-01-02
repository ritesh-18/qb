// L1, L2: expand around all 2n - 1 centres, counting every palindrome found: O(n^2) time, O(1) space.
// L3: the same expansion relaxes pieces[hi + 1] from pieces[lo] + 1 (fewest palindromic pieces
//     for each prefix); cuts = pieces - 1. O(n^2) time, O(n) space.
import java.util.*;

class Solution {
    public int countSubstrings(String s) {
        int n = s.length(), count = 0;
        for (int c = 0; c < 2 * n - 1; c++) {
            int lo = c >> 1, hi = lo + (c & 1);
            while (lo >= 0 && hi < n && s.charAt(lo) == s.charAt(hi)) {
                count++;
                lo--;
                hi++;
            }
        }
        return count;
    }

    public int minPalindromeCuts(String s) {
        int n = s.length();
        if (n == 0) return 0;
        int[] pieces = new int[n + 1];
        for (int i = 1; i <= n; i++) pieces[i] = i; // worst case: every character on its own
        for (int c = 0; c < 2 * n - 1; c++) {
            int lo = c >> 1, hi = lo + (c & 1);
            while (lo >= 0 && hi < n && s.charAt(lo) == s.charAt(hi)) {
                pieces[hi + 1] = Math.min(pieces[hi + 1], pieces[lo] + 1);
                lo--;
                hi++;
            }
        }
        return pieces[n] - 1;
    }
}
