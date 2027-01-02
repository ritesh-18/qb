// L1/L2 searchRotated: binary search; one half around mid is always sorted, so check whether the
//   target lies in it. O(log n).
// L3 searchRotatedWithDuplicates: the same, shrinking both ends when lo, mid and hi are all equal.
//   O(log n) average, O(n) worst case.
import java.util.*;

class Solution {
    public int searchRotated(int[] nums, int target) {
        int lo = 0, hi = nums.length - 1;
        while (lo <= hi) {
            int mid = lo + ((hi - lo) >> 1);
            int m = nums[mid];
            if (m == target) return mid;
            if (nums[lo] <= m) { // left half [lo, mid] is sorted
                if (nums[lo] <= target && target < m) hi = mid - 1;
                else lo = mid + 1;
            } else {             // right half [mid, hi] is sorted
                if (m < target && target <= nums[hi]) lo = mid + 1;
                else hi = mid - 1;
            }
        }
        return -1;
    }

    public boolean searchRotatedWithDuplicates(int[] nums, int target) {
        int lo = 0, hi = nums.length - 1;
        while (lo <= hi) {
            int mid = lo + ((hi - lo) >> 1);
            int m = nums[mid], l = nums[lo];
            if (m == target) return true;
            if (l == m && m == nums[hi]) { // can't tell which half is sorted; neither end is the target
                lo++;
                hi--;
            } else if (l <= m) {
                if (l <= target && target < m) hi = mid - 1;
                else lo = mid + 1;
            } else {
                if (m < target && target <= nums[hi]) lo = mid + 1;
                else hi = mid - 1;
            }
        }
        return false;
    }
}
