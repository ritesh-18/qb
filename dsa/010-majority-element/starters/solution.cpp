// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.

class Solution {
public:
    // L1, L2. L1 (L2: O(n) time, O(1) extra space). Strictly more than n/2 times, or null.
    optional<int> majorityElement(vector<int>& nums) {
        throw logic_error("TODO");
    }

    // L2. L2: exactly the Boyer-Moore first pass described in the README.
    optional<int> boyerMooreCandidate(vector<int>& nums) {
        throw logic_error("TODO");
    }

    // L3. L3: every value appearing strictly more than n/k times, ascending. O(k) extra space.
    vector<int> majorityElementsK(vector<int>& nums, int k) {
        throw logic_error("TODO");
    }
};
