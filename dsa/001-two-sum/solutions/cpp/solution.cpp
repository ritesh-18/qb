// Two Sum.
// L1/L2 twoSum: one pass with a hash map of first indices. O(n) time, O(n) space.
// L2 twoSumSorted: two pointers from both ends. O(n) time, O(1) space.
// L3 twoSumAllPairs: count values, pair each a with target - a. O(n + d log d).
// L3 TwoSumStream: add is O(1); find scans the distinct values, O(d).

class Solution {
public:
    optional<vector<int>> twoSum(vector<int>& nums, int target) {
        unordered_map<long long, int> firstIndex;
        for (int j = 0; j < (int)nums.size(); j++) {
            auto it = firstIndex.find((long long)target - nums[j]);
            if (it != firstIndex.end()) return vector<int>{it->second, j};
            firstIndex.emplace(nums[j], j);  // keeps the first index if already present
        }
        return nullopt;
    }

    optional<vector<int>> twoSumSorted(vector<int>& sorted, int target) {
        int lo = 0, hi = (int)sorted.size() - 1;
        while (lo < hi) {
            long long sum = (long long)sorted[lo] + sorted[hi];
            if (sum == target) return vector<int>{lo, hi};
            if (sum < target) lo++;
            else hi--;
        }
        return nullopt;
    }

    vector<vector<int>> twoSumAllPairs(vector<int>& nums, int target) {
        unordered_map<long long, int> counts;
        for (int x : nums) counts[x]++;
        vector<vector<int>> pairs;
        for (auto& [a, c] : counts) {
            long long b = (long long)target - a;
            if (a < b && counts.count(b)) pairs.push_back({(int)a, (int)b});
            else if (a == b && c >= 2) pairs.push_back({(int)a, (int)a});
        }
        sort(pairs.begin(), pairs.end());
        return pairs;
    }
};

class TwoSumStream {
    unordered_map<long long, int> counts;

public:
    TwoSumStream() {}

    void add(int n) { counts[n]++; }

    bool find(int target) {
        for (auto& [a, c] : counts) {
            long long b = (long long)target - a;
            if (b != a ? counts.count(b) > 0 : c >= 2) return true;
        }
        return false;
    }
};
