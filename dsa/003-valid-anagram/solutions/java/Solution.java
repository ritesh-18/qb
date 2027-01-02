// L1 isAnagram: 26 letter counts, O(n) time, O(1) space.
// L2 findAnagrams: sliding window with a running count of mismatched letters, O(n + m).
// L3 isAnagramUnicode: NFC-normalise, then count code points in a hash map, O(n).
import java.text.Normalizer;
import java.util.*;

class Solution {
    public boolean isAnagram(String s, String t) {
        if (s.length() != t.length()) return false;
        int[] counts = new int[26];
        for (int i = 0; i < s.length(); i++) {
            counts[s.charAt(i) - 'a']++;
            counts[t.charAt(i) - 'a']--;
        }
        for (int c : counts) if (c != 0) return false;
        return true;
    }

    public int[] findAnagrams(String s, String p) {
        int m = p.length();
        if (m == 0 || m > s.length()) return new int[0];
        int[] diff = new int[26]; // count in window minus count in p
        for (int i = 0; i < m; i++) diff[p.charAt(i) - 'a']--;
        int mismatched = 0;
        for (int d : diff) if (d != 0) mismatched++;

        List<Integer> out = new ArrayList<>();
        for (int i = 0; i < s.length(); i++) {
            mismatched += bump(diff, s.charAt(i) - 'a', +1);
            if (i >= m) mismatched += bump(diff, s.charAt(i - m) - 'a', -1);
            if (i >= m - 1 && mismatched == 0) out.add(i - m + 1);
        }
        return out.stream().mapToInt(Integer::intValue).toArray();
    }

    /** Applies delta to diff[c]; returns the change in the number of mismatched letters. */
    private static int bump(int[] diff, int c, int delta) {
        int before = diff[c];
        diff[c] = before + delta;
        if (before == 0) return 1;
        return diff[c] == 0 ? -1 : 0;
    }

    public boolean isAnagramUnicode(String s, String t) {
        Map<Integer, Integer> counts = new HashMap<>();
        Normalizer.normalize(s, Normalizer.Form.NFC).codePoints().forEach(cp -> counts.merge(cp, 1, Integer::sum));
        int[] cps = Normalizer.normalize(t, Normalizer.Form.NFC).codePoints().toArray();
        for (int cp : cps) {
            Integer c = counts.get(cp);
            if (c == null) return false;
            if (c == 1) counts.remove(cp); else counts.put(cp, c - 1);
        }
        return counts.isEmpty();
    }
}
