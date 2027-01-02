// Search in Rotated Sorted Array.
// L1/L2 searchRotated: binary search; one half of [lo, hi] is always sorted, so check whether the
//    target lies in it. O(log n) time, O(1) space.
// L3 searchRotatedWithDuplicates: same, but when both ends equal the middle, shrink both ends.
//    O(log n) average, O(n) worst case.

class Solution {
public:
    int searchRotated(vector<int>& nums, int target) {
        int lo = 0, hi = (int)nums.size() - 1;
        while (lo <= hi) {
            int mid = lo + (hi - lo) / 2;
            int m = nums[mid];
            if (m == target) return mid;
            if (nums[lo] <= m) {  // left half sorted
                if (nums[lo] <= target && target < m) hi = mid - 1;
                else lo = mid + 1;
            } else {  // right half sorted
                if (m < target && target <= nums[hi]) lo = mid + 1;
                else hi = mid - 1;
            }
        }
        return -1;
    }

    bool searchRotatedWithDuplicates(vector<int>& nums, int target) {
        int lo = 0, hi = (int)nums.size() - 1;
        while (lo <= hi) {
            int mid = lo + (hi - lo) / 2;
            int m = nums[mid], l = nums[lo];
            if (m == target) return true;
            if (l == m && m == nums[hi]) {
                // Can't tell which half is sorted; neither end is the target, so shrink both.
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
};
