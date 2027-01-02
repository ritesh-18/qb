// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.

class Solution {
public:
    // L1, L2. L1 (L2: must be O(n)). Must not modify nums.
    bool containsDuplicate(vector<int>& nums) {
        throw logic_error("TODO");
    }

    // L2. L2: the first value seen for the second time, reading left to right.
    optional<int> firstRepeated(vector<int>& nums) {
        throw logic_error("TODO");
    }

    // L3. L3: equal values at most k positions apart.
    bool containsNearbyDuplicate(vector<int>& nums, int k) {
        throw logic_error("TODO");
    }

    // L3. L3: values within valueDiff, at most indexDiff positions apart.
    bool containsNearbyAlmostDuplicate(vector<int>& nums, int indexDiff, int valueDiff) {
        throw logic_error("TODO");
    }
};
