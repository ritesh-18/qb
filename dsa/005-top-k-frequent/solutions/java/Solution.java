// L1/L2 topKFrequent, topKFrequentWords: count in a hash map, then bucket sort by frequency, O(n)
//   plus sorting only inside the buckets used (ties: smaller value / lexicographically first).
// L3 FrequencyTracker: hash map of counts; add/remove/count O(1), top(k) O(d) via buckets.
import java.util.*;

class Solution {
    public int[] topKFrequent(int[] nums, int k) {
        TopK.checkK(k);
        Map<Integer, Integer> counts = new HashMap<>();
        for (int x : nums) counts.merge(x, 1, Integer::sum);
        return TopK.byBuckets(counts, k, Comparator.<Integer>naturalOrder())
                .stream().mapToInt(Integer::intValue).toArray();
    }

    public String[] topKFrequentWords(String[] words, int k) {
        TopK.checkK(k);
        Map<String, Integer> counts = new HashMap<>();
        for (String w : words) counts.merge(w, 1, Integer::sum);
        return TopK.byBuckets(counts, k, Comparator.<String>naturalOrder()).toArray(new String[0]);
    }
}

final class TopK {
    static void checkK(int k) {
        if (k < 1) throw new IllegalArgumentException("k must be a positive integer, got " + k);
    }

    /** bucket[f] holds the keys seen exactly f times; walk from the highest frequency down. */
    static <T> List<T> byBuckets(Map<T, Integer> counts, int k, Comparator<T> cmp) {
        int maxFreq = 0;
        for (int c : counts.values()) maxFreq = Math.max(maxFreq, c);
        List<List<T>> buckets = new ArrayList<>(maxFreq + 1);
        for (int f = 0; f <= maxFreq; f++) buckets.add(new ArrayList<>());
        for (Map.Entry<T, Integer> e : counts.entrySet()) buckets.get(e.getValue()).add(e.getKey());

        List<T> out = new ArrayList<>();
        for (int f = maxFreq; f >= 1 && out.size() < k; f--) {
            List<T> b = buckets.get(f);
            if (b.isEmpty()) continue;
            b.sort(cmp);
            for (T x : b) {
                out.add(x);
                if (out.size() == k) break;
            }
        }
        return out;
    }
}

class FrequencyTracker {
    private final Map<String, Integer> counts = new HashMap<>();

    public FrequencyTracker() {
    }

    public void add(String item) {
        counts.merge(item, 1, Integer::sum);
    }

    public boolean remove(String item) {
        Integer c = counts.get(item);
        if (c == null) return false;
        if (c == 1) counts.remove(item); else counts.put(item, c - 1);
        return true;
    }

    public int count(String item) {
        return counts.getOrDefault(item, 0);
    }

    public String[] top(int k) {
        TopK.checkK(k);
        return TopK.byBuckets(counts, k, Comparator.<String>naturalOrder()).toArray(new String[0]);
    }
}
