// L1 binarySearch: classic binary search on the inclusive range [lo, hi], O(log n).
// L2 searchInsert: lower bound on the half-open range [lo, hi), O(log n).
// (L3 searchUnknownSize takes a callback object and is TypeScript-only for now.)
import java.util.*;

class Solution {
    public int binarySearch(int[] nums, int target) {
        int lo = 0, hi = nums.length - 1;
        while (lo <= hi) {
            int mid = lo + ((hi - lo) >> 1);
            if (nums[mid] == target) return mid;
            if (nums[mid] < target) lo = mid + 1;
            else hi = mid - 1;
        }
        return -1;
    }

    public int searchInsert(int[] nums, int target) {
        // Invariant: everything before lo is < target, everything from hi on is >= target.
        int lo = 0, hi = nums.length;
        while (lo < hi) {
            int mid = lo + ((hi - lo) >> 1);
            if (nums[mid] < target) lo = mid + 1;
            else hi = mid;
        }
        return lo;
    }
}
