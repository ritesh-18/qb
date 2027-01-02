// L1, L2: BFS over pattern buckets ("hot" is in "*ot", "h*t", "ho*"): neighbours share a bucket,
//         and each bucket is scanned once. O(N * L^2) time for N words of length L.
// L3: BFS layer by layer recording every shortest-path parent, stopping at the end word's layer,
//     then DFS back from the end word to list all shortest ladders, sorted.
import java.util.*;

class Solution {
    private static String pattern(String w, int i) {
        return w.substring(0, i) + '*' + w.substring(i + 1);
    }

    private static Map<String, List<String>> buildBuckets(Collection<String> words, int len) {
        Map<String, List<String>> buckets = new HashMap<>();
        for (String w : words) {
            for (int i = 0; i < len; i++) buckets.computeIfAbsent(pattern(w, i), p -> new ArrayList<>()).add(w);
        }
        return buckets;
    }

    /** Words of the right length plus beginWord, or null when endWord is unreachable by definition. */
    private static Set<String> usableWords(String beginWord, String endWord, String[] wordList) {
        int len = beginWord.length();
        if (endWord.length() != len) return null;
        Set<String> dict = new LinkedHashSet<>();
        for (String w : wordList) if (w.length() == len) dict.add(w);
        if (!dict.contains(endWord)) return null;
        dict.add(beginWord);
        return dict;
    }

    public int ladderLength(String beginWord, String endWord, String[] wordList) {
        if (beginWord.equals(endWord)) return 1;
        Set<String> dict = usableWords(beginWord, endWord, wordList);
        if (dict == null) return 0;
        int len = beginWord.length();
        Map<String, List<String>> buckets = buildBuckets(dict, len);
        Set<String> seen = new HashSet<>(List.of(beginWord));
        List<String> frontier = List.of(beginWord);
        for (int steps = 1; !frontier.isEmpty(); steps++) {
            List<String> next = new ArrayList<>();
            for (String w : frontier) {
                for (int i = 0; i < len; i++) {
                    List<String> list = buckets.remove(pattern(w, i)); // never scan a bucket twice
                    if (list == null) continue;
                    for (String v : list) {
                        if (v.equals(endWord)) return steps + 1;
                        if (seen.add(v)) next.add(v);
                    }
                }
            }
            frontier = next;
        }
        return 0;
    }

    public String[][] findLadders(String beginWord, String endWord, String[] wordList) {
        if (beginWord.equals(endWord)) return new String[][] {{beginWord}};
        Set<String> dict = usableWords(beginWord, endWord, wordList);
        if (dict == null) return new String[0][];
        int len = beginWord.length();
        Map<String, List<String>> buckets = buildBuckets(dict, len);
        Map<String, List<String>> parents = new HashMap<>();
        Map<String, Integer> depth = new HashMap<>(Map.of(beginWord, 0));
        List<String> frontier = List.of(beginWord);
        boolean found = false;
        for (int d = 0; !frontier.isEmpty() && !found; d++) {
            List<String> next = new ArrayList<>();
            for (String w : frontier) {
                for (int i = 0; i < len; i++) {
                    List<String> list = buckets.get(pattern(w, i));
                    if (list == null) continue;
                    for (String v : list) {
                        Integer dv = depth.get(v);
                        if (dv == null) {
                            depth.put(v, d + 1);
                            parents.put(v, new ArrayList<>(List.of(w)));
                            next.add(v);
                            if (v.equals(endWord)) found = true;
                        } else if (dv == d + 1) {
                            parents.get(v).add(w); // another shortest way into v
                        }
                    }
                }
            }
            frontier = next;
        }
        if (!found) return new String[0][];
        List<String[]> out = new ArrayList<>();
        Deque<String> path = new ArrayDeque<>();
        path.push(endWord);
        walk(endWord, beginWord, parents, path, out);
        out.sort((a, b) -> String.join(" ", a).compareTo(String.join(" ", b)));
        return out.toArray(new String[0][]);
    }

    private static void walk(String w, String beginWord, Map<String, List<String>> parents, Deque<String> path, List<String[]> out) {
        if (w.equals(beginWord)) {
            out.add(path.toArray(new String[0])); // the stack top is beginWord: already in order
            return;
        }
        for (String p : parents.get(w)) {
            path.push(p);
            walk(p, beginWord, parents, path, out);
            path.pop();
        }
    }
}
