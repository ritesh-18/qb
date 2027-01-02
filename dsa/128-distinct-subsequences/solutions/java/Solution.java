// L1: 1-D DP ways[j] = ways to form t[..j] from the prefix of s read so far, updated right to left:
//     O(|s| * |t|) time, O(|t|) space. L2: the same mod 1e9+7.
// L3: SubsequenceCounter keeps that DP row and, per character, the positions of t holding it (in
//     descending order), so each pushed character costs O(occurrences in t). countDistinctSubsequences
//     adds "total so far" per character minus what the same character added last time: O(n).
import java.util.*;

class Solution {
    static final int MOD = 1_000_000_007;

    public long numDistinct(String s, String t) {
        int n = t.length();
        long[] ways = new long[n + 1];
        ways[0] = 1;
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            for (int j = Math.min(n, i + 1); j >= 1; j--) {
                if (t.charAt(j - 1) == ch) ways[j] += ways[j - 1];
            }
        }
        return ways[n];
    }

    public int numDistinctMod(String s, String t) {
        SubsequenceCounter counter = new SubsequenceCounter(t);
        counter.push(s);
        return counter.count();
    }

    public int countDistinctSubsequences(String s) {
        long total = 1; // counts the empty subsequence
        Map<Character, Long> lastContribution = new HashMap<>();
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            long prev = lastContribution.getOrDefault(ch, 0L);
            long added = ((total - prev) % MOD + MOD) % MOD;
            lastContribution.put(ch, (prev + added) % MOD);
            total = (total + added) % MOD;
        }
        return (int) ((total - 1 + MOD) % MOD);
    }
}

class SubsequenceCounter {
    private final int[] ways;
    private final Map<Character, int[]> positions = new HashMap<>(); // 1-based positions in t, descending

    public SubsequenceCounter(String t) {
        ways = new int[t.length() + 1];
        ways[0] = 1;
        Map<Character, List<Integer>> lists = new HashMap<>();
        for (int j = t.length(); j >= 1; j--) lists.computeIfAbsent(t.charAt(j - 1), k -> new ArrayList<>()).add(j);
        for (Map.Entry<Character, List<Integer>> e : lists.entrySet()) {
            positions.put(e.getKey(), e.getValue().stream().mapToInt(Integer::intValue).toArray());
        }
    }

    public void push(String chunk) {
        for (int i = 0; i < chunk.length(); i++) {
            int[] list = positions.get(chunk.charAt(i));
            if (list == null) continue; // a character not in t changes nothing
            for (int j : list) {
                int v = ways[j] + ways[j - 1];
                ways[j] = v >= Solution.MOD ? v - Solution.MOD : v;
            }
        }
    }

    public int count() {
        return ways[ways.length - 1];
    }
}
