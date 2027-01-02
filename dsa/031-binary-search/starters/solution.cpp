// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Note: L3 is TypeScript/JavaScript-only in C++ for now (searchUnknownSize: an interface with methods (a callback object)).

class Solution {
public:
    // L1, L2. L1 (and L2: must be O(log n)). Index of target in a sorted, duplicate-free array, or -1.
    int binarySearch(vector<int>& nums, int target) {
        throw logic_error("TODO");
    }

    // L2. L2. First index i with nums[i] >= target (nums.length if none). nums may contain duplicates.
    int searchInsert(vector<int>& nums, int target) {
        throw logic_error("TODO");
    }
};
