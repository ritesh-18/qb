// L1, L2: Kadane's algorithm: the best sum ending here is x or (best ending before) + x: O(n), O(1).
// L2 range: restart the running sum when it is negative, remembering where the best run started.
// L3: circular: either the best run doesn't wrap (Kadane), or it wraps and equals total minus the
//     minimum subarray; if every number is negative, the plain maximum wins. O(n).
import java.util.*;

class Solution {
    private static void assertNonEmpty(int[] nums) {
        if (nums.length == 0) throw new IllegalArgumentException("nums must contain at least one element");
    }

    public int maxSubarray(int[] nums) {
        assertNonEmpty(nums);
        long cur = nums[0], best = cur;
        for (int i = 1; i < nums.length; i++) {
            cur = Math.max(nums[i], cur + nums[i]);
            best = Math.max(best, cur);
        }
        return (int) best;
    }

    public MaxSubarrayRangeResult maxSubarrayRange(int[] nums) {
        assertNonEmpty(nums);
        long cur = nums[0], best = cur;
        int curStart = 0, bestStart = 0, bestEnd = 0;
        for (int i = 1; i < nums.length; i++) {
            if (cur >= 0) {
                cur += nums[i];
            } else {
                cur = nums[i];
                curStart = i;
            }
            if (cur > best) {
                best = cur;
                bestStart = curStart;
                bestEnd = i;
            }
        }
        return new MaxSubarrayRangeResult((int) best, bestStart, bestEnd);
    }

    public int maxCircularSubarray(int[] nums) {
        assertNonEmpty(nums);
        long total = 0, curMax = 0, bestMax = Long.MIN_VALUE, curMin = 0, bestMin = Long.MAX_VALUE;
        for (int x : nums) {
            total += x;
            curMax = Math.max(x, curMax + x);
            bestMax = Math.max(bestMax, curMax);
            curMin = Math.min(x, curMin + x);
            bestMin = Math.min(bestMin, curMin);
        }
        if (bestMax < 0) return (int) bestMax; // all negative: wrapping would mean taking nothing
        return (int) Math.max(bestMax, total - bestMin);
    }
}
