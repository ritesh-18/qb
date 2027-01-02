// Find Minimum in Rotated Sorted Array.
// L1/L2 findMin, findRotationCount: binary search comparing nums[mid] with nums[hi]; the minimum stays
//    in [lo, hi]. O(log n) time, O(1) space.
// L3 findMinWithDuplicates: on a tie drop nums[hi] (a copy remains at mid). O(log n) average,
//    O(n) worst case.

class Solution {
public:
    int findRotationCount(vector<int>& nums) {
        if (nums.empty()) throw RangeError("nums must not be empty");
        int lo = 0, hi = (int)nums.size() - 1;
        while (lo < hi) {
            int mid = lo + (hi - lo) / 2;
            if (nums[mid] > nums[hi]) lo = mid + 1;  // the drop is right of mid
            else hi = mid;                           // the minimum is mid or left of it
        }
        return lo;
    }

    int findMin(vector<int>& nums) { return nums[findRotationCount(nums)]; }

    int findMinWithDuplicates(vector<int>& nums) {
        if (nums.empty()) throw RangeError("nums must not be empty");
        int lo = 0, hi = (int)nums.size() - 1;
        while (lo < hi) {
            int mid = lo + (hi - lo) / 2;
            if (nums[mid] > nums[hi]) lo = mid + 1;
            else if (nums[mid] < nums[hi]) hi = mid;
            else hi--;  // can't tell which side; nums[hi] has a copy at mid, so dropping it is safe
        }
        return nums[lo];
    }
};
