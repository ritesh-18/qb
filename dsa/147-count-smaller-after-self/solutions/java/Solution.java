// L1, L2: coordinate-compress the values, then scan right to left with a Fenwick tree counting the
//         values already seen: each answer is a prefix sum of strictly smaller ranks. O(n log n).
// L3: scan left to right; earlier elements greater than 2 * v = seen - (earlier elements <= 2v),
//     found by binary search on the sorted values plus a Fenwick prefix sum. O(n log n).
import java.util.*;

class Solution {
    /** Fenwick tree over positions 1..n: point add, prefix sum. */
    private static final class Fenwick {
        private final int[] tree;

        Fenwick(int n) {
            tree = new int[n + 1];
        }

        void add(int i, int delta) {
            for (; i < tree.length; i += i & -i) tree[i] += delta;
        }

        int prefix(int i) { // sum of positions 1..i
            int s = 0;
            for (; i > 0; i -= i & -i) s += tree[i];
            return s;
        }
    }

    private static long[] sortedUnique(long[] values) {
        return Arrays.stream(values).sorted().distinct().toArray();
    }

    /** Number of elements of `sorted` that are < x (strict) or <= x (inclusive). */
    private static int countBelow(long[] sorted, long x, boolean inclusive) {
        int lo = 0, hi = sorted.length;
        while (lo < hi) {
            int mid = (lo + hi) >>> 1;
            if (sorted[mid] < x || (inclusive && sorted[mid] == x)) lo = mid + 1;
            else hi = mid;
        }
        return lo;
    }

    public int[] countSmaller(long[] nums) {
        long[] values = sortedUnique(nums);
        Fenwick bit = new Fenwick(values.length);
        int[] out = new int[nums.length];
        for (int i = nums.length - 1; i >= 0; i--) {
            int rank = countBelow(values, nums[i], false) + 1;
            out[i] = bit.prefix(rank - 1); // strictly smaller
            bit.add(rank, 1);
        }
        return out;
    }

    public long reversePairs(int[] nums) {
        long[] wide = Arrays.stream(nums).asLongStream().toArray();
        long[] values = sortedUnique(wide);
        Fenwick bit = new Fenwick(values.length);
        long count = 0;
        int seen = 0;
        for (long v : wide) {
            int notGreater = bit.prefix(countBelow(values, 2 * v, true)); // earlier elements <= 2v
            count += seen - notGreater;
            bit.add(countBelow(values, v, false) + 1, 1);
            seen++;
        }
        return count;
    }
}
