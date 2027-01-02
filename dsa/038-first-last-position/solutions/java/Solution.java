// L1/L2 searchRange: lower bound and upper bound binary searches, O(log n).
// L3 countInRange: upperBound(hi) - lowerBound(lo), O(log n).
import java.util.*;

class Solution {
    /** First index with nums[i] >= target (nums.length if none). */
    private static int lowerBound(int[] nums, long target) {
        int lo = 0, hi = nums.length;
        while (lo < hi) {
            int mid = (lo + hi) >>> 1;
            if (nums[mid] < target) lo = mid + 1;
            else hi = mid;
        }
        return lo;
    }

    /** First index with nums[i] > target (nums.length if none). */
    private static int upperBound(int[] nums, long target) {
        return lowerBound(nums, target + 1);
    }

    public int[] searchRange(int[] nums, int target) {
        int first = lowerBound(nums, target);
        if (first == nums.length || nums[first] != target) return new int[] { -1, -1 };
        return new int[] { first, upperBound(nums, target) - 1 };
    }

    public int countInRange(int[] nums, int lo, int hi) {
        if (lo > hi) throw new IllegalArgumentException("lo must be <= hi");
        return upperBound(nums, hi) - lowerBound(nums, lo);
    }
}
