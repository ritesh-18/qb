// 3Sum and k-Sum.
// L1/L2 threeSum: sort a copy, fix the smallest value, two pointers on the rest, skipping duplicates.
//    O(n^2) time.
// L2 threeSumClosest: the same sweep, tracking the closest sum. O(n^2).
// L3 kSum: reduce k-sum to (k-1)-sum until k = 2 (two pointers), with min/max pruning. O(n^(k-1)).

class Solution {
    vector<vector<int>> kSumFrom(const vector<int>& a, int start, int k, long long target) {
        int n = a.size();
        vector<vector<int>> result;
        if (n - start < k) return result;

        if (k == 2) {
            int lo = start, hi = n - 1;
            while (lo < hi) {
                long long sum = (long long)a[lo] + a[hi];
                if (sum < target) lo++;
                else if (sum > target) hi--;
                else {
                    result.push_back({a[lo], a[hi]});
                    lo++;
                    hi--;
                    while (lo < hi && a[lo] == a[lo - 1]) lo++;
                }
            }
            return result;
        }

        for (int i = start; i <= n - k; i++) {
            long long v = a[i];
            if (i > start && a[i] == a[i - 1]) continue;
            if (v * k > target) break;                              // smallest possible sum is too big
            if (v + (long long)a[n - 1] * (k - 1) < target) continue;  // largest possible sum is too small
            for (auto& rest : kSumFrom(a, i + 1, k - 1, target - v)) {
                rest.insert(rest.begin(), a[i]);
                result.push_back(move(rest));
            }
        }
        return result;
    }

public:
    vector<vector<int>> threeSum(vector<int>& nums) {
        vector<int> a = nums;
        sort(a.begin(), a.end());
        int n = a.size();
        vector<vector<int>> result;
        for (int i = 0; i < n - 2; i++) {
            if (a[i] > 0) break;                         // everything to the right is positive too
            if (i > 0 && a[i] == a[i - 1]) continue;     // same first value, same triplets
            int lo = i + 1, hi = n - 1;
            while (lo < hi) {
                long long sum = (long long)a[i] + a[lo] + a[hi];
                if (sum < 0) lo++;
                else if (sum > 0) hi--;
                else {
                    result.push_back({a[i], a[lo], a[hi]});
                    lo++;
                    hi--;
                    while (lo < hi && a[lo] == a[lo - 1]) lo++;  // skip duplicate seconds
                }
            }
        }
        return result;
    }

    int threeSumClosest(vector<int>& nums, int target) {
        if (nums.size() < 3) throw invalid_argument("need at least 3 numbers");
        vector<int> a = nums;
        sort(a.begin(), a.end());
        long long best = (long long)a[0] + a[1] + a[2];
        for (int i = 0; i + 2 < (int)a.size(); i++) {
            int lo = i + 1, hi = (int)a.size() - 1;
            while (lo < hi) {
                long long sum = (long long)a[i] + a[lo] + a[hi];
                if (llabs(sum - target) < llabs(best - target)) best = sum;
                if (sum < target) lo++;
                else if (sum > target) hi--;
                else return (int)sum;  // can't get closer than exact
            }
        }
        return (int)best;
    }

    vector<vector<int>> kSum(vector<int>& nums, int k, long long target) {
        if (k < 2) throw invalid_argument("k must be an integer >= 2");
        vector<int> a = nums;
        sort(a.begin(), a.end());
        return kSumFrom(a, 0, k, target);
    }
};
