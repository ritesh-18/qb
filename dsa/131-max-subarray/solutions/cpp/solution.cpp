// 131 · Maximum Subarray
// L1 maxSubarray: Kadane's algorithm. O(n) time, O(1) space.
// L2 maxSubarrayRange: Kadane tracking where the running sum starts (earliest best range).
// L3 maxCircularSubarray: the best wrapping subarray is total minus the minimum subarray;
//    if every number is negative, the plain maximum is the answer. O(n).

class Solution {
    static void assertNonEmpty(const vector<int>& nums) {
        if (nums.empty()) throw invalid_argument("nums must contain at least one element");
    }

public:
    int maxSubarray(vector<int>& nums) {
        assertNonEmpty(nums);
        long long cur = nums[0], best = cur;
        for (size_t i = 1; i < nums.size(); i++) {
            cur = max<long long>(nums[i], cur + nums[i]);
            best = max(best, cur);
        }
        return best;
    }

    MaxSubarrayRangeResult maxSubarrayRange(vector<int>& nums) {
        assertNonEmpty(nums);
        long long cur = nums[0], best = cur;
        int curStart = 0, bestStart = 0, bestEnd = 0;
        for (int i = 1; i < (int)nums.size(); i++) {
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
        MaxSubarrayRangeResult res;
        res.sum = best;
        res.start = bestStart;
        res.end = bestEnd;
        return res;
    }

    int maxCircularSubarray(vector<int>& nums) {
        assertNonEmpty(nums);
        long long total = 0, curMax = 0, bestMax = LLONG_MIN, curMin = 0, bestMin = LLONG_MAX;
        for (int x : nums) {
            total += x;
            curMax = max<long long>(x, curMax + x);
            bestMax = max(bestMax, curMax);
            curMin = min<long long>(x, curMin + x);
            bestMin = min(bestMin, curMin);
        }
        if (bestMax < 0) return bestMax;  // all negative: wrapping would mean taking nothing
        return max(bestMax, total - bestMin);
    }
};
