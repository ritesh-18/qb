// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.

class Solution {
public:
    // L1, L2. L1 (and L2: O(log(min(m, n)))). Median of the two sorted arrays combined. RangeError if both are empty.
    double findMedianSortedArrays(vector<int>& a, vector<int>& b) {
        throw logic_error("TODO");
    }

    // L3. L3. k-th smallest (1-based) of the two sorted arrays combined. RangeError for a bad k.
    int kthOfTwoSorted(vector<int>& a, vector<int>& b, int k) {
        throw logic_error("TODO");
    }
};
