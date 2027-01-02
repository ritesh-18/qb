// 081 · Subsets
// L1 subsets: backtracking, every node of the recursion tree is a subset. O(n · 2^n).
// L3 subsetsWithSum: include/exclude search pruned by the min/max sum still reachable
//    from each index (values may be negative). O(n · 2^n) worst case.

class Solution {
    static void assertDistinct(const vector<int>& nums) {
        if (unordered_set<int>(nums.begin(), nums.end()).size() != nums.size())
            throw invalid_argument("subsets: nums must contain distinct values");
    }

    void collect(const vector<int>& nums, int start, vector<int>& cur, vector<vector<int>>& out) {
        out.push_back(cur);
        for (int i = start; i < (int)nums.size(); i++) {
            cur.push_back(nums[i]);
            collect(nums, i + 1, cur, out);
            cur.pop_back();
        }
    }

public:
    vector<vector<int>> subsets(vector<int>& nums) {
        assertDistinct(nums);
        vector<vector<int>> out;
        vector<int> cur;
        collect(nums, 0, cur, out);
        return out;
    }

    vector<vector<int>> subsetsWithSum(vector<int>& nums, int target) {
        assertDistinct(nums);
        int n = nums.size();
        // From index i on, the sum can still change by between minRest[i] and maxRest[i].
        vector<long long> minRest(n + 1, 0), maxRest(n + 1, 0);
        for (int i = n - 1; i >= 0; i--) {
            minRest[i] = minRest[i + 1] + min(nums[i], 0);
            maxRest[i] = maxRest[i + 1] + max(nums[i], 0);
        }
        vector<vector<int>> out;
        vector<int> cur;
        function<void(int, long long)> go = [&](int i, long long need) {
            if (need < minRest[i] || need > maxRest[i]) return;  // unreachable from here
            if (i == n) {
                if (need == 0) out.push_back(cur);
                return;
            }
            cur.push_back(nums[i]);
            go(i + 1, need - nums[i]);
            cur.pop_back();
            go(i + 1, need);
        };
        go(0, target);
        return out;
    }
};
