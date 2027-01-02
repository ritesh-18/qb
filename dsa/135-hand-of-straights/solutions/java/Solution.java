// L1, L2: count each card, then walk the distinct values in sorted order: the smallest remaining value
//         must start c groups, consuming c of each of the next groupSize values. O(n log n).
// L3: the same greedy, recording each group as it is formed.
import java.util.*;

class Solution {
    /** Greedy split; adds the groups to `groups` when it is not null. */
    private static boolean split(int[] hand, int groupSize, List<int[]> groups) {
        if (groupSize < 1) throw new IllegalArgumentException("groupSize must be an integer >= 1");
        if (hand.length % groupSize != 0) return false;
        TreeMap<Long, Integer> counts = new TreeMap<>();
        for (int v : hand) counts.merge((long) v, 1, Integer::sum);
        for (long v : new ArrayList<>(counts.keySet())) {
            int c = counts.get(v);
            if (c == 0) continue;
            for (int k = 0; k < groupSize; k++) {
                int have = counts.getOrDefault(v + k, 0);
                if (have < c) return false;
                counts.put(v + k, have - c);
            }
            if (groups != null) {
                for (int t = 0; t < c; t++) {
                    int[] g = new int[groupSize];
                    for (int k = 0; k < groupSize; k++) g[k] = (int) (v + k);
                    groups.add(g);
                }
            }
        }
        return true;
    }

    public boolean isNStraightHand(int[] hand, int groupSize) {
        return split(hand, groupSize, null);
    }

    public int[][] formStraights(int[] hand, int groupSize) {
        List<int[]> groups = new ArrayList<>();
        return split(hand, groupSize, groups) ? groups.toArray(new int[0][]) : null;
    }
}
