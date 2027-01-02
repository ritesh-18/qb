// 082 · Combination Sum
// L1/L2 combinationSum: sort, then backtrack in lexicographic order. A reachability table
//    canMake[i][r] ("r can be formed from sorted[i..]") means we only enter branches that
//    end in an answer, so the work is proportional to the output. O(n · target + output).
// L3 combinationSum4: ordered sequences, ways[t] = sum of ways[t - c]. O(target · n).

class Solution {
    static constexpr int MOD = 1'000'000'007;

    static void assertCandidates(const vector<int>& c) {
        for (int x : c)
            if (x <= 0) throw invalid_argument("candidates must be positive integers");
        if (unordered_set<int>(c.begin(), c.end()).size() != c.size())
            throw invalid_argument("candidates must be distinct");
    }
    static void assertTarget(int target) {
        if (target < 0) throw invalid_argument("target must be a non-negative integer");
    }

public:
    // limit == INT_MAX means "no limit" (TypeScript's Infinity).
    vector<vector<int>> combinationSum(vector<int>& candidates, int target, int limit) {
        assertCandidates(candidates);
        assertTarget(target);
        if (limit < 0) throw invalid_argument("limit must be a non-negative integer or Infinity");
        vector<int> sorted = candidates;
        sort(sorted.begin(), sorted.end());
        int n = sorted.size();
        // Unbounded-knapsack reachability, built from the last candidate backwards.
        vector<vector<char>> canMake(n + 1, vector<char>(target + 1, 0));
        canMake[n][0] = 1;
        for (int i = n - 1; i >= 0; i--) {
            int c = sorted[i];
            for (int r = 0; r <= target; r++)
                canMake[i][r] = canMake[i + 1][r] | (r >= c ? canMake[i][r - c] : 0);
        }
        vector<vector<int>> out;
        if (limit == 0 || !canMake[0][target]) return out;
        vector<int> cur;
        function<void(int, int)> go = [&](int start, int remaining) {
            if (remaining == 0) {
                out.push_back(cur);
                return;
            }
            for (int j = start; j < n && (int)out.size() < limit; j++) {
                int c = sorted[j];
                if (c > remaining) break;              // sorted: nothing later fits either
                if (!canMake[j][remaining - c]) continue;  // dead branch
                cur.push_back(c);
                go(j, remaining - c);                  // j again: reuse is allowed
                cur.pop_back();
            }
        };
        go(0, target);
        return out;
    }

    int combinationSum4(vector<int>& nums, int target) {
        assertCandidates(nums);
        assertTarget(target);
        vector<long long> ways(target + 1, 0);
        ways[0] = 1;
        for (int t = 1; t <= target; t++) {
            long long sum = 0;
            for (int c : nums)
                if (c <= t) sum = (sum + ways[t - c]) % MOD;
            ways[t] = sum;
        }
        return ways[target];
    }
};
