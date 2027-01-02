// Subarray Sum Equals K (prefix sums + hash map).
// L1/L2 subarraySum: sum(i..j) = prefix[j+1] - prefix[i], so count earlier prefixes equal to prefix - k.
//    O(n) time, O(n) space.
// L3 longestSubarrayWithSum: remember the FIRST index of each prefix value. O(n).
// L3 countSubarraysDivisibleBy: count equal prefix remainders mod k. O(n) time, O(min(n, k)) space.

class Solution {
public:
    long long subarraySum(vector<int>& nums, int k) {
        unordered_map<long long, int> seen{{0, 1}};  // the empty prefix
        long long prefix = 0, count = 0;
        for (int x : nums) {
            prefix += x;
            auto it = seen.find(prefix - k);
            if (it != seen.end()) count += it->second;
            seen[prefix]++;
        }
        return count;
    }

    optional<vector<int>> longestSubarrayWithSum(vector<int>& nums, int k) {
        unordered_map<long long, int> firstAt{{0, -1}};  // prefix 0 "ends" before index 0
        long long prefix = 0;
        optional<vector<int>> best;
        for (int j = 0; j < (int)nums.size(); j++) {
            prefix += nums[j];
            auto it = firstAt.find(prefix - k);
            if (it != firstAt.end()) {
                int start = it->second + 1;
                // A later equal length always has a larger start, so only '>' replaces.
                if (!best || j - start > (*best)[1] - (*best)[0]) best = vector<int>{start, j};
            }
            firstAt.emplace(prefix, j);  // keeps the first index
        }
        return best;
    }

    int countSubarraysDivisibleBy(vector<int>& nums, int k) {
        if (k < 1) throw invalid_argument("k must be a positive integer, got " + to_string(k));
        unordered_map<int, int> seen{{0, 1}};
        long long rem = 0;
        long long count = 0;
        for (int x : nums) {
            rem = ((rem + x) % k + k) % k;  // C++ % keeps the sign; force it into 0..k-1
            count += seen[(int)rem]++;
        }
        return (int)count;
    }
};
