// Split Array Largest Sum (binary search on the answer).
// L1/L2 splitArray: smallest cap in [max, total] whose greedy split needs <= k parts (fewer parts can
//    always be split further without raising the max). O(n log(sum)).
// L3 splitArrayParts: greedy split at that cap, closing a part early when the remaining elements are
//    only just enough to give every remaining part one element. O(n log(sum)).

class Solution {
    static void validate(const vector<int>& nums, int k) {
        if (k < 1 || k > (int)nums.size())
            throw RangeError("k must be an integer in 1.." + to_string(nums.size()));
    }

    // Fewest contiguous parts with every part sum <= cap. Assumes cap >= max(nums).
    static int partsNeeded(const vector<int>& nums, long long cap) {
        int parts = 1;
        long long sum = 0;
        for (int x : nums) {
            if (sum + x > cap) {
                parts++;
                sum = 0;
            }
            sum += x;
        }
        return parts;
    }

public:
    long long splitArray(vector<int>& nums, int k) {
        validate(nums, k);
        long long lo = 0, hi = 0;
        for (int x : nums) {
            lo = max(lo, (long long)x);
            hi += x;
        }
        while (lo < hi) {
            long long mid = lo + (hi - lo) / 2;
            if (partsNeeded(nums, mid) <= k) hi = mid;
            else lo = mid + 1;
        }
        return lo;
    }

    vector<vector<int>> splitArrayParts(vector<int>& nums, int k) {
        long long cap = splitArray(nums, k);
        int n = nums.size();
        vector<vector<int>> parts;
        vector<int> current;
        long long sum = 0;
        for (int i = 0; i < n; i++) {
            int stillNeeded = k - (int)parts.size() - 1;  // parts needed after the current one
            if (!current.empty() && (sum + nums[i] > cap || n - i <= stillNeeded)) {
                parts.push_back(move(current));
                current.clear();
                sum = 0;
            }
            current.push_back(nums[i]);
            sum += nums[i];
        }
        parts.push_back(move(current));
        return parts;
    }
};
