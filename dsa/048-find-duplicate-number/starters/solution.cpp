// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.

class Solution {
public:
    // L1, L2. L1 + L2: nums has n + 1 values, each in 1..n. Exactly one value appears more than once
    // (maybe many times). Return it without modifying nums.
    // L2: O(n) time and O(1) extra space.
    int findDuplicate(vector<int>& nums) {
        throw logic_error("TODO");
    }

    // L3. L3: nums has n values, each in 1..n, each appearing once or twice.
    // Return the values that appear twice, in ascending order.
    // O(n) time, O(1) extra space besides the output; nums must hold its original values when you return.
    vector<int> findAllDuplicates(vector<int>& nums) {
        throw logic_error("TODO");
    }
};
