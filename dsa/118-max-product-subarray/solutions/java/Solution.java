// L1, L2: track the largest and smallest product of a subarray ending here (a negative number
//         swaps them): O(n) time, O(1) space.
// L3: the same scan, also carrying where each running product started, to report the best span.
import java.util.*;

class Solution {
    public double maxProduct(double[] nums) {
        if (nums.length == 0) throw new IllegalArgumentException("nums must not be empty");
        for (double x : nums) {
            if (!Double.isFinite(x)) throw new IllegalArgumentException("nums must be finite numbers");
        }
        double hi = nums[0], lo = nums[0], best = nums[0];
        for (int i = 1; i < nums.length; i++) {
            double x = nums[i], a = hi * x, b = lo * x;
            hi = Math.max(x, Math.max(a, b));
            lo = Math.min(x, Math.min(a, b));
            best = Math.max(best, hi);
        }
        return best + 0.0; // turns -0 into 0
    }

    public MaxProductSubarrayResult maxProductSubarray(int[] nums) {
        if (nums.length == 0) throw new IllegalArgumentException("nums must not be empty");
        long hi = nums[0], lo = nums[0];
        int hiStart = 0, loStart = 0;
        long best = nums[0];
        int bestStart = 0, bestEnd = 0;
        for (int i = 1; i < nums.length; i++) {
            long x = nums[i];
            long[][] options = {{x, i}, {hi * x, hiStart}, {lo * x, loStart}}; // {product, start}
            long[] nh = options[0], nl = options[0];
            for (long[] o : options) {
                if (o[0] > nh[0]) nh = o;
                if (o[0] < nl[0]) nl = o;
            }
            hi = nh[0];
            hiStart = (int) nh[1];
            lo = nl[0];
            loStart = (int) nl[1];
            if (hi > best) {
                best = hi;
                bestStart = hiStart;
                bestEnd = i;
            }
        }
        return new MaxProductSubarrayResult((int) best, bestStart, bestEnd);
    }
}
