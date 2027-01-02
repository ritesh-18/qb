// L1/L2 findMin, findRotationCount: binary search comparing nums[mid] with nums[hi] to find the
//   drop, O(log n).
// L3 findMinWithDuplicates: the same, but on a tie drop nums[hi] (a copy is at mid), O(log n)
//   average, O(n) worst case.
import java.util.*;

class Solution {
    public int findMin(int[] nums) {
        return nums[findRotationCount(nums)];
    }

    public int findRotationCount(int[] nums) {
        if (nums.length == 0) throw new IllegalArgumentException("nums must not be empty");
        int lo = 0, hi = nums.length - 1; // invariant: the minimum is in [lo, hi]
        while (lo < hi) {
            int mid = lo + ((hi - lo) >> 1);
            if (nums[mid] > nums[hi]) lo = mid + 1; // the drop is right of mid
            else hi = mid;                          // the minimum is mid or left of it
        }
        return lo;
    }

    public int findMinWithDuplicates(int[] nums) {
        if (nums.length == 0) throw new IllegalArgumentException("nums must not be empty");
        int lo = 0, hi = nums.length - 1;
        while (lo < hi) {
            int mid = lo + ((hi - lo) >> 1);
            if (nums[mid] > nums[hi]) lo = mid + 1;
            else if (nums[mid] < nums[hi]) hi = mid;
            else hi--; // can't tell which side; nums[hi] has a copy at mid, so dropping it is safe
        }
        return nums[lo];
    }
}
