// 112 · House Robber
// L1/L2 rob: best = max(skip this house, rob it + best two back), two rolling values.
//    O(n) time, O(1) space.
// L3 robWithPlan: keep the full table, then walk back to recover which houses were robbed.

class Solution {
    static void validate(const vector<int>& nums) {
        for (int x : nums)
            if (x < 0) throw invalid_argument("amounts must be non-negative numbers");
    }

public:
    long long rob(vector<int>& nums) {
        validate(nums);
        long long skip = 0, take = 0;  // best before the previous house, best so far
        for (int x : nums) {
            long long next = max(take, skip + x);
            skip = take;
            take = next;
        }
        return take;
    }

    RobWithPlanResult robWithPlan(vector<int>& nums) {
        validate(nums);
        int n = nums.size();
        vector<long long> best(n + 1, 0);  // best[i] = best total using houses 0..i-1
        for (int i = 1; i <= n; i++) best[i] = max(best[i - 1], (i >= 2 ? best[i - 2] : 0) + nums[i - 1]);
        RobWithPlanResult res;
        res.total = best[n];
        for (int i = n; i >= 1;) {
            if (best[i] == best[i - 1]) {
                i -= 1;  // house i-1 was skipped
            } else {
                res.houses.push_back(i - 1);  // robbed, so i-2 was not
                i -= 2;
            }
        }
        reverse(res.houses.begin(), res.houses.end());
        return res;
    }
};
