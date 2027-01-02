// L1, L2: each ADJACENT word pair gives at most one rule (the first differing letter); a word
//         followed by its own strict prefix is impossible. Kahn's topological sort over the
//         letters; a cycle leaves letters behind. O(total characters + 26^2).
// L3: Kahn's algorithm always taking the smallest ready letter; the order is unique iff exactly one
//     letter is ready at every step.
import java.util.*;

class Solution {
    /** Returns {present, indegree} and fills adj; null when a word precedes its own prefix. */
    private static int[][] buildGraph(String[] words, boolean[][] adj) {
        int[] present = new int[26];
        for (String w : words) {
            for (int i = 0; i < w.length(); i++) {
                int c = w.charAt(i) - 'a';
                if (c < 0 || c >= 26) throw new IllegalArgumentException("words may contain only a-z, got \"" + w + "\"");
                present[c] = 1;
            }
        }
        int[] indegree = new int[26];
        for (int i = 0; i + 1 < words.length; i++) {
            String a = words[i], b = words[i + 1];
            int len = Math.min(a.length(), b.length());
            int j = 0;
            while (j < len && a.charAt(j) == b.charAt(j)) j++;
            if (j == len) {
                if (a.length() > b.length()) return null; // "abc" before "ab" can't happen in any order
                continue;
            }
            int x = a.charAt(j) - 'a', y = b.charAt(j) - 'a';
            if (!adj[x][y]) {
                adj[x][y] = true;
                indegree[y]++;
            }
        }
        return new int[][] {present, indegree};
    }

    public String alienOrder(String[] words) {
        boolean[][] adj = new boolean[26][26];
        int[][] g = buildGraph(words, adj);
        if (g == null) return "";
        int[] present = g[0], indegree = g[1];
        int[] queue = new int[26];
        int tail = 0, total = 0;
        for (int c = 0; c < 26; c++) {
            total += present[c];
            if (present[c] == 1 && indegree[c] == 0) queue[tail++] = c;
        }
        StringBuilder out = new StringBuilder();
        for (int head = 0; head < tail; head++) {
            int c = queue[head];
            out.append((char) ('a' + c));
            for (int d = 0; d < 26; d++) {
                if (adj[c][d] && --indegree[d] == 0) queue[tail++] = d;
            }
        }
        return out.length() == total ? out.toString() : ""; // fewer letters output means a cycle
    }

    public AlienOrderDetailsResult alienOrderDetails(String[] words) {
        boolean[][] adj = new boolean[26][26];
        int[][] g = buildGraph(words, adj);
        if (g == null) return new AlienOrderDetailsResult("", false);
        int[] present = g[0], indegree = g[1];
        TreeSet<Integer> ready = new TreeSet<>();
        int total = 0;
        for (int c = 0; c < 26; c++) {
            total += present[c];
            if (present[c] == 1 && indegree[c] == 0) ready.add(c);
        }
        StringBuilder out = new StringBuilder();
        boolean unique = true;
        while (!ready.isEmpty()) {
            if (ready.size() > 1) unique = false; // two letters could go next: two different orders exist
            int c = ready.pollFirst();            // smallest available letter
            out.append((char) ('a' + c));
            for (int d = 0; d < 26; d++) {
                if (adj[c][d] && --indegree[d] == 0) ready.add(d);
            }
        }
        if (out.length() != total) return new AlienOrderDetailsResult("", false);
        return new AlienOrderDetailsResult(out.toString(), unique);
    }
}
