// L1/L2 groupAnagrams: group by a letter-count key in an insertion-ordered map, O(total length).
// L3 AnagramIndex: map from key to group; add O(len), remove O(len + group size), anagramsOf O(len + group).
import java.util.*;

class Solution {
    public String[][] groupAnagrams(String[] words) {
        Map<String, List<String>> groups = new LinkedHashMap<>(); // groups in order of first appearance
        for (String w : words) groups.computeIfAbsent(anagramKey(w), k -> new ArrayList<>()).add(w);
        String[][] out = new String[groups.size()][];
        int i = 0;
        for (List<String> g : groups.values()) out[i++] = g.toArray(new String[0]);
        return out;
    }

    public String anagramKey(String word) {
        return Keys.of(word);
    }
}

final class Keys {
    /** 26 comma-separated letter counts, e.g. "2,1,0,...,0" for "aab". */
    static String of(String word) {
        int[] counts = new int[26];
        for (int i = 0; i < word.length(); i++) counts[word.charAt(i) - 'a']++;
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 26; i++) {
            if (i > 0) sb.append(',');
            sb.append(counts[i]);
        }
        return sb.toString();
    }
}

class AnagramIndex {
    private final Map<String, List<String>> groups = new HashMap<>();

    public AnagramIndex() {
    }

    public void add(String word) {
        groups.computeIfAbsent(Keys.of(word), k -> new ArrayList<>()).add(word);
    }

    public boolean remove(String word) {
        String key = Keys.of(word);
        List<String> g = groups.get(key);
        if (g == null || !g.remove(word)) return false;
        if (g.isEmpty()) groups.remove(key); // don't leave empty groups behind
        return true;
    }

    public String[] anagramsOf(String word) {
        List<String> g = groups.get(Keys.of(word));
        return g == null ? new String[0] : g.toArray(new String[0]);
    }

    public int groupCount() {
        return groups.size();
    }
}
