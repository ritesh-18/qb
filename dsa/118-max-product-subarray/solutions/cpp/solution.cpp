// 118 · Maximum Product Subarray
// Track the largest and smallest product ending at each index (a negative number swaps
// them). O(n) time, O(1) space.
// L3 maxProductSubarray also tracks where each running product starts.

class Solution {
public:
    double maxProduct(vector<double>& nums) {
        if (nums.empty()) throw invalid_argument("nums must not be empty");
        for (double x : nums)
            if (!isfinite(x)) throw invalid_argument("nums must be finite numbers");
        double hi = nums[0], lo = nums[0], best = nums[0];
        for (size_t i = 1; i < nums.size(); i++) {
            double x = nums[i], a = hi * x, b = lo * x;
            hi = max({x, a, b});
            lo = min({x, a, b});
            best = max(best, hi);
        }
        return best + 0.0;  // turns -0 into 0
    }

    MaxProductSubarrayResult maxProductSubarray(vector<int>& nums) {
        if (nums.empty()) throw invalid_argument("nums must not be empty");
        long long hi = nums[0], lo = nums[0];
        int hiStart = 0, loStart = 0;
        long long bestProduct = nums[0];
        int bestStart = 0, bestEnd = 0;
        for (int i = 1; i < (int)nums.size(); i++) {
            long long x = nums[i];
            pair<long long, int> options[3] = {{x, i}, {hi * x, hiStart}, {lo * x, loStart}};
            auto nh = options[0], nl = options[0];
            for (auto& o : options) {
                if (o.first > nh.first) nh = o;
                if (o.first < nl.first) nl = o;
            }
            tie(hi, hiStart) = nh;
            tie(lo, loStart) = nl;
            if (hi > bestProduct) {
                bestProduct = hi;
                bestStart = hiStart;
                bestEnd = i;
            }
        }
        MaxProductSubarrayResult res;
        res.product = bestProduct;
        res.start = bestStart;
        res.end = bestEnd;
        return res;
    }
};
