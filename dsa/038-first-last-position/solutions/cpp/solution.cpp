// Find First and Last Position of Element in Sorted Array.
// L1/L2 searchRange: lower bound for the first index, upper bound - 1 for the last. O(log n).
// L3 countInRange: upperBound(hi) - lowerBound(lo). O(log n).

class Solution {
public:
    vector<int> searchRange(vector<int>& nums, int target) {
        auto first = lower_bound(nums.begin(), nums.end(), target);
        if (first == nums.end() || *first != target) return {-1, -1};
        auto last = upper_bound(first, nums.end(), target);
        return {int(first - nums.begin()), int(last - nums.begin()) - 1};
    }

    int countInRange(vector<int>& nums, int lo, int hi) {
        if (lo > hi) throw RangeError("lo must be <= hi");
        return int(upper_bound(nums.begin(), nums.end(), hi) - lower_bound(nums.begin(), nums.end(), lo));
    }
};
