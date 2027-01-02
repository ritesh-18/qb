// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.

class Solution {
public:
    // L1, L2. L1 (and L2: must be O(n)). Indices [i, j] with i < j, or null.
    optional<vector<int>> twoSum(vector<int>& nums, int target) {
        throw logic_error("TODO");
    }

    // L2. L2: input is sorted ascending. O(1) extra space.
    optional<vector<int>> twoSumSorted(vector<int>& sorted, int target) {
        throw logic_error("TODO");
    }

    // L3. L3: every distinct value pair [a, b] with a <= b, sorted by a.
    vector<vector<int>> twoSumAllPairs(vector<int>& nums, int target) {
        throw logic_error("TODO");
    }
};

// L3. L3: numbers arrive one at a time.
class TwoSumStream {
public:
    TwoSumStream() {
    }

    void add(int n) {
        throw logic_error("TODO");
    }

    bool find(int target) {
        throw logic_error("TODO");
    }
};
