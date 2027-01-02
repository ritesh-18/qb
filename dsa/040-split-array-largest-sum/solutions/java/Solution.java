// L1/L2 splitArray: binary search on the largest part sum in [max, total]; a greedy pass counts
//   the parts needed. O(n log(total)).
// L3 splitArrayParts: find the cap, then split greedily, also closing a part early when the
//   remaining elements are only just enough for the remaining parts.
import java.util.*;

class Solution {
    public long splitArray(int[] nums, int k) {
        if (k < 1 || k > nums.length) throw new IllegalArgumentException("k must be an integer in 1.." + nums.length);
        long lo = 0, hi = 0; // no part lighter than the largest element; one part holds everything
        for (int x : nums) {
            lo = Math.max(lo, x);
            hi += x;
        }
        // Smallest cap needing at most k parts (parts can always be split further without raising the max).
        while (lo < hi) {
            long mid = lo + (hi - lo) / 2;
            if (partsNeeded(nums, mid) <= k) hi = mid;
            else lo = mid + 1;
        }
        return lo;
    }

    /** Fewest contiguous parts with every part sum <= cap (greedy). Assumes cap >= max(nums). */
    private static int partsNeeded(int[] nums, long cap) {
        int parts = 1;
        long sum = 0;
        for (int x : nums) {
            if (sum + x > cap) {
                parts++;
                sum = 0;
            }
            sum += x;
        }
        return parts;
    }

    public int[][] splitArrayParts(int[] nums, int k) {
        long cap = splitArray(nums, k);
        int n = nums.length;
        List<int[]> parts = new ArrayList<>();
        int start = 0;
        long sum = 0;
        for (int i = 0; i < n; i++) {
            int stillNeeded = k - parts.size() - 1; // parts still needed after the current one
            if (i > start && (sum + nums[i] > cap || n - i <= stillNeeded)) {
                parts.add(Arrays.copyOfRange(nums, start, i));
                start = i;
                sum = 0;
            }
            sum += nums[i];
        }
        parts.add(Arrays.copyOfRange(nums, start, n));
        return parts.toArray(new int[0][]);
    }
}
