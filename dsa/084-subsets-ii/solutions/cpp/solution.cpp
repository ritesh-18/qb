// 084 · Subsets II
// L1/L2 subsetsWithDup: sort, then at each depth pick each value at most once.
//    Work is proportional to the number of distinct subsets. O(n · #subsets).
// L3 subsetsWithDupOfSize: the same walk, stopping at size k and pruning when too few
//    elements remain.

class Solution {
public:
    vector<vector<int>> subsetsWithDup(vector<int>& nums) {
        vector<int> sorted = nums;
        sort(sorted.begin(), sorted.end());
        int n = sorted.size();
        vector<vector<int>> out;
        vector<int> cur;
        function<void(int)> go = [&](int start) {
            out.push_back(cur);
            for (int i = start; i < n; i++) {
                if (i > start && sorted[i] == sorted[i - 1]) continue;  // same value, same depth
                cur.push_back(sorted[i]);
                go(i + 1);
                cur.pop_back();
            }
        };
        go(0);
        return out;
    }

    vector<vector<int>> subsetsWithDupOfSize(vector<int>& nums, int k) {
        if (k < 0) throw invalid_argument("k must be a non-negative integer");
        vector<int> sorted = nums;
        sort(sorted.begin(), sorted.end());
        int n = sorted.size();
        vector<vector<int>> out;
        vector<int> cur;
        function<void(int)> go = [&](int start) {
            if ((int)cur.size() == k) {
                out.push_back(cur);
                return;
            }
            for (int i = start; i < n; i++) {
                if (n - i < k - (int)cur.size()) break;  // not enough elements left
                if (i > start && sorted[i] == sorted[i - 1]) continue;
                cur.push_back(sorted[i]);
                go(i + 1);
                cur.pop_back();
            }
        };
        if (k <= n) go(0);
        return out;
    }
};
