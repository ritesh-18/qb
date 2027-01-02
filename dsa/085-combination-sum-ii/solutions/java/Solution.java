// L1, L2: sort, backtrack with each candidate used at most once, skipping equal values at the same
//         depth and stopping once a candidate exceeds the remainder. Output in lexicographic order.
// L3: k distinct numbers from 1..maxValue summing to n, pruned by the smallest and largest sums
//     reachable with the numbers left (arithmetic series bounds).
import java.util.*;

class Solution {
    public int[][] combinationSum2(int[] candidates, int target) {
        for (int c : candidates) {
            if (c <= 0) throw new IllegalArgumentException("candidate " + c + " must be a positive integer");
        }
        if (target < 0) throw new IllegalArgumentException("target must be a non-negative integer");
        int[] sorted = candidates.clone();
        Arrays.sort(sorted);
        List<int[]> out = new ArrayList<>();
        build2(sorted, 0, target, new int[sorted.length], 0, out);
        return out.toArray(new int[0][]);
    }

    private static void build2(int[] a, int start, int remaining, int[] cur, int size, List<int[]> out) {
        if (remaining == 0) {
            out.add(Arrays.copyOf(cur, size));
            return;
        }
        for (int i = start; i < a.length; i++) {
            if (a[i] > remaining) break;
            if (i > start && a[i] == a[i - 1]) continue;
            cur[size] = a[i];
            build2(a, i + 1, remaining - a[i], cur, size + 1, out);
        }
    }

    public int[][] combinationSumK(int k, int n, int maxValue) {
        if (k < 1) throw new IllegalArgumentException("k must be a positive integer");
        if (maxValue < 1) throw new IllegalArgumentException("maxValue must be a positive integer");
        List<int[]> out = new ArrayList<>();
        buildK(1, k, n, maxValue, new int[k], 0, out);
        return out.toArray(new int[0][]);
    }

    /** Sum of r consecutive integers starting at a. */
    private static long run(long a, long r) {
        return r * (2 * a + r - 1) / 2;
    }

    private static void buildK(int next, int left, long need, int maxValue, int[] cur, int size, List<int[]> out) {
        if (left == 0) {
            if (need == 0) out.add(cur.clone());
            return;
        }
        if ((long) maxValue - next + 1 < left) return; // not enough numbers left
        if (need < run(next, left) || need > run((long) maxValue - left + 1, left)) return;
        for (int v = next; v <= maxValue - left + 1; v++) {
            if (run(v, left) > need) break; // the smallest sum from here is already too big
            cur[size] = v;
            buildK(v + 1, left - 1, need - v, maxValue, cur, size + 1, out);
        }
    }
}
