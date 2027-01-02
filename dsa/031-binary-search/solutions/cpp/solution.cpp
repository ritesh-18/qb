// Binary Search. (L3 searchUnknownSize is not available in C++.)
// L1/L2 binarySearch: inclusive range [lo, hi]. O(log n) time, O(1) space.
// L2 searchInsert: lower bound on the half-open range [lo, hi). O(log n).

class Solution {
public:
    int binarySearch(vector<int>& nums, int target) {
        int lo = 0, hi = (int)nums.size() - 1;
        while (lo <= hi) {
            int mid = lo + (hi - lo) / 2;
            if (nums[mid] == target) return mid;
            if (nums[mid] < target) lo = mid + 1;
            else hi = mid - 1;
        }
        return -1;
    }

    int searchInsert(vector<int>& nums, int target) {
        // Invariant: everything before lo is < target, everything from hi on is >= target.
        int lo = 0, hi = nums.size();
        while (lo < hi) {
            int mid = lo + (hi - lo) / 2;
            if (nums[mid] < target) lo = mid + 1;
            else hi = mid;
        }
        return lo;
    }
};
