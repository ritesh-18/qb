// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.

class Solution {
public:
    // L1, L2. L1 (and L2: must be O(log(m*n))). Matrix rows are sorted and each row starts after the previous one ends.
    bool searchMatrix(vector<vector<int>>& matrix, int target) {
        throw logic_error("TODO");
    }

    // L2. L2. [row, col] of the target, or null.
    optional<vector<int>> locate(vector<vector<int>>& matrix, int target) {
        throw logic_error("TODO");
    }

    // L3. L3. Rows sorted left to right, columns sorted top to bottom. O(m + n).
    bool searchMatrixII(vector<vector<int>>& matrix, int target) {
        throw logic_error("TODO");
    }

    // L3. L3. k-th smallest value (1-based) in a row- and column-sorted matrix. RangeError for a bad k.
    int kthSmallest(vector<vector<int>>& matrix, int k) {
        throw logic_error("TODO");
    }
};
