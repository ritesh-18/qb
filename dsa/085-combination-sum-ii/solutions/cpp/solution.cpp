// 085 · Combination Sum II
// L1/L2 combinationSum2: sort, recurse from i + 1, skip equal values at the same depth,
//    break once a value exceeds what is left.
// L3 combinationSumK: k distinct numbers from 1..maxValue summing to n, pruned by the
//    smallest and largest sums still possible.

class Solution {
public:
    vector<vector<int>> combinationSum2(vector<int>& candidates, int target) {
        for (int c : candidates)
            if (c <= 0) throw invalid_argument("candidates must be positive integers");
        if (target < 0) throw invalid_argument("target must be a non-negative integer");
        vector<int> sorted = candidates;
        sort(sorted.begin(), sorted.end());
        int n = sorted.size();
        vector<vector<int>> out;
        vector<int> cur;
        function<void(int, int)> go = [&](int start, int remaining) {
            if (remaining == 0) {
                out.push_back(cur);
                return;
            }
            for (int i = start; i < n; i++) {
                int c = sorted[i];
                if (c > remaining) break;
                if (i > start && c == sorted[i - 1]) continue;
                cur.push_back(c);
                go(i + 1, remaining - c);
                cur.pop_back();
            }
        };
        go(0, target);
        return out;
    }

    vector<vector<int>> combinationSumK(int k, int n, int maxValue) {
        if (k < 1) throw invalid_argument("k must be a positive integer");
        if (maxValue < 1) throw invalid_argument("maxValue must be a positive integer");
        // Sum of r consecutive integers starting at a.
        auto run = [](long long a, long long r) { return r * (2 * a + r - 1) / 2; };
        vector<vector<int>> out;
        vector<int> cur;
        function<void(int, int, long long)> go = [&](int next, int left, long long need) {
            if (left == 0) {
                if (need == 0) out.push_back(cur);
                return;
            }
            if (maxValue - next + 1 < left) return;  // not enough numbers left
            if (need < run(next, left) || need > run(maxValue - left + 1, left)) return;
            for (int v = next; v <= maxValue - left + 1; v++) {
                if (run(v, left) > need) break;  // smallest possible sum is already too big
                cur.push_back(v);
                go(v + 1, left - 1, need - v);
                cur.pop_back();
            }
        };
        go(1, k, n);
        return out;
    }
};
