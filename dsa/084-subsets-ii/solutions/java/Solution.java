// L1, L2: sort, then backtrack; at each depth skip a value equal to the one just tried there,
//         so every distinct subset appears once: O(n * 2^n) worst case, output-sensitive.
// L3: the same search cut off at size k, pruning when too few elements remain: O(k * C(n, k)).
import java.util.*;

class Solution {
    public int[][] subsetsWithDup(int[] nums) {
        int[] sorted = nums.clone();
        Arrays.sort(sorted);
        List<int[]> out = new ArrayList<>();
        build(sorted, -1, 0, new int[sorted.length], 0, out);
        return out.toArray(new int[0][]);
    }

    public int[][] subsetsWithDupOfSize(int[] nums, int k) {
        if (k < 0) throw new IllegalArgumentException("k must be a non-negative integer");
        int[] sorted = nums.clone();
        Arrays.sort(sorted);
        List<int[]> out = new ArrayList<>();
        if (k <= sorted.length) build(sorted, k, 0, new int[sorted.length], 0, out);
        return out.toArray(new int[0][]);
    }

    /** k == -1 collects every subset; otherwise only those of size k. */
    private static void build(int[] a, int k, int start, int[] cur, int size, List<int[]> out) {
        if (k < 0 || size == k) {
            out.add(Arrays.copyOf(cur, size));
            if (k >= 0) return;
        }
        for (int i = start; i < a.length; i++) {
            if (k >= 0 && a.length - i < k - size) break; // not enough elements left to reach size k
            if (i > start && a[i] == a[i - 1]) continue;   // same value at the same depth: skip
            cur[size] = a[i];
            build(a, k, i + 1, cur, size + 1, out);
        }
    }
}
