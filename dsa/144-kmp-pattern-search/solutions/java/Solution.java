// L1, L2: Knuth-Morris-Pratt: the prefix function pi (longest proper border of each prefix) lets the
//         scan fall back without re-reading text, so findAll is O(n + m) and reports overlaps.
// L3: StreamMatcher keeps only the KMP state (matched length) between pushes: O(1) amortised each.
import java.util.*;

class Solution {
    public int[] prefixFunction(String s) {
        int[] pi = new int[s.length()];
        int k = 0;
        for (int i = 1; i < s.length(); i++) {
            while (k > 0 && s.charAt(i) != s.charAt(k)) k = pi[k - 1];
            if (s.charAt(i) == s.charAt(k)) k++;
            pi[i] = k;
        }
        return pi;
    }

    public int[] findAll(String text, String pattern) {
        int m = pattern.length();
        if (m == 0 || m > text.length()) return new int[0];
        int[] pi = prefixFunction(pattern);
        List<Integer> out = new ArrayList<>();
        int k = 0; // characters of the pattern matched so far
        for (int i = 0; i < text.length(); i++) {
            while (k > 0 && text.charAt(i) != pattern.charAt(k)) k = pi[k - 1];
            if (text.charAt(i) == pattern.charAt(k)) k++;
            if (k == m) {
                out.add(i - m + 1);
                k = pi[k - 1]; // keep going: matches may overlap
            }
        }
        return out.stream().mapToInt(Integer::intValue).toArray();
    }
}

class StreamMatcher {
    private final String pattern;
    private final int[] pi;
    private int k = 0;
    private int matches = 0;

    public StreamMatcher(String pattern) {
        if (pattern.isEmpty()) throw new IllegalArgumentException("pattern must not be empty");
        this.pattern = pattern;
        this.pi = new Solution().prefixFunction(pattern);
    }

    public boolean push(String ch) {
        if (ch.length() != 1) throw new IllegalArgumentException("push takes exactly one character");
        char c = ch.charAt(0);
        while (k > 0 && c != pattern.charAt(k)) k = pi[k - 1];
        if (c == pattern.charAt(k)) k++;
        if (k == pattern.length()) {
            matches++;
            k = pi[k - 1];
            return true;
        }
        return false;
    }

    public int count() {
        return matches;
    }

    public void reset() {
        k = 0;
        matches = 0;
    }
}
