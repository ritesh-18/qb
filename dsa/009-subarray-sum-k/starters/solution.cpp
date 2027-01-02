// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.

class Solution {
public:
    // L1, L2. L1 (L2: must be O(n)). Number of non-empty contiguous subarrays summing to k.
    long long subarraySum(vector<int>& nums, int k) {
        throw logic_error("TODO");
    }

    // L3. L3: inclusive [start, end] of the longest subarray summing to k; ties -> smallest start.
    optional<vector<int>> longestSubarrayWithSum(vector<int>& nums, int k) {
        throw logic_error("TODO");
    }

    // L3. L3: number of subarrays whose sum is divisible by k (k a positive integer).
    int countSubarraysDivisibleBy(vector<int>& nums, int k) {
        throw logic_error("TODO");
    }
};
