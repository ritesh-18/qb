// L1, L2: suffix DP ok[i] = "s[i..] can be segmented", trying only word lengths up to the longest
//         word: O(n * maxLen) substring checks.
// L3: memoised DFS that follows only positions the ok[] table marks as completable, so no work is
//     wasted on dead ends; output-sensitive, sorted.
import java.util.*;

class Solution {
    private static boolean[] suffixTable(String s, Set<String> dict, int maxLen) {
        int n = s.length();
        boolean[] ok = new boolean[n + 1];
        ok[n] = true;
        for (int i = n - 1; i >= 0; i--) {
            for (int j = i + 1; j <= Math.min(n, i + maxLen); j++) {
                if (ok[j] && dict.contains(s.substring(i, j))) {
                    ok[i] = true;
                    break;
                }
            }
        }
        return ok;
    }

    private static int prepare(String[] words, Set<String> dict) {
        int maxLen = 0;
        for (String w : words) {
            if (w.isEmpty()) continue; // the empty word never helps
            dict.add(w);
            maxLen = Math.max(maxLen, w.length());
        }
        return maxLen;
    }

    public boolean wordBreak(String s, String[] words) {
        Set<String> dict = new HashSet<>();
        int maxLen = prepare(words, dict);
        return suffixTable(s, dict, maxLen)[0];
    }

    public String[] wordBreakAll(String s, String[] words) {
        Set<String> dict = new HashSet<>();
        int maxLen = prepare(words, dict);
        boolean[] ok = suffixTable(s, dict, maxLen);
        if (!ok[0]) return new String[0];
        if (s.isEmpty()) return new String[] {""};
        List<String> all = new ArrayList<>(build(s, 0, dict, maxLen, ok, new HashMap<>()));
        Collections.sort(all);
        return all.toArray(new String[0]);
    }

    private static List<String> build(String s, int i, Set<String> dict, int maxLen, boolean[] ok, Map<Integer, List<String>> memo) {
        if (i == s.length()) return List.of("");
        List<String> cached = memo.get(i);
        if (cached != null) return cached;
        List<String> out = new ArrayList<>();
        for (int j = i + 1; j <= Math.min(s.length(), i + maxLen); j++) {
            if (!ok[j]) continue;
            String word = s.substring(i, j);
            if (!dict.contains(word)) continue;
            for (String rest : build(s, j, dict, maxLen, ok, memo)) out.add(rest.isEmpty() ? word : word + " " + rest);
        }
        memo.put(i, out);
        return out;
    }
}
