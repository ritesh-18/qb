// 125 · Target Sum
// L1/L2: choosing the '+' numbers P gives sum(P) = (total + target) / 2, so count subsets
//    with that sum (0/1 knapsack, iterating sums downwards). O(n · total).
// L3 listExpressions: backtracking, pruned when the remaining numbers can't close the gap.

class Solution {
    static constexpr int MOD = 1'000'000'007;

    static void validate(const vector<int>& nums) {
        for (int x : nums)
            if (x < 0) throw invalid_argument("nums must be non-negative integers");
    }

    // Sum the '+' group must reach, or -1 if impossible.
    static long long subsetTarget(const vector<int>& nums, int target) {
        long long total = accumulate(nums.begin(), nums.end(), 0LL);
        if (llabs(target) > total || (total + target) % 2 != 0) return -1;
        return (total + target) / 2;
    }

public:
    int findTargetSumWays(vector<int>& nums, int target) {
        validate(nums);
        long long p = subsetTarget(nums, target);
        if (p < 0) return 0;
        vector<long long> ways(p + 1, 0);
        ways[0] = 1;
        for (int x : nums)
            for (long long s = p; s >= x; s--) ways[s] += ways[s - x];
        return ways[p];
    }

    int targetSumWaysMod(vector<int>& nums, int target) {
        validate(nums);
        long long p = subsetTarget(nums, target);
        if (p < 0) return 0;
        vector<int> ways(p + 1, 0);
        ways[0] = 1;
        for (int x : nums)
            for (long long s = p; s >= x; s--) ways[s] = (ways[s] + ways[s - x]) % MOD;
        return ways[p];
    }

    vector<string> listExpressions(vector<int>& nums, int target) {
        validate(nums);
        int n = nums.size();
        vector<long long> suffix(n + 1, 0);
        for (int i = n - 1; i >= 0; i--) suffix[i] = suffix[i + 1] + nums[i];
        vector<string> out;
        string parts;
        function<void(int, long long)> go = [&](int i, long long sum) {
            if (llabs(target - sum) > suffix[i]) return;  // can't reach the target any more
            if (i == n) {
                out.push_back(parts);
                return;
            }
            size_t mark = parts.size();
            string x = to_string(nums[i]);
            parts += '+' + x;
            go(i + 1, sum + nums[i]);
            parts.resize(mark);
            parts += '-' + x;
            go(i + 1, sum - nums[i]);
            parts.resize(mark);
        };
        go(0, 0);
        return out;
    }
};
