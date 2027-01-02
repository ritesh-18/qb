// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { int val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };

class Solution {
public:
    // L1, L2. L1 + L2. Values column by column, left to right; inside a column top to bottom, ties left to right. L2: O(n), deep trees.
    vector<vector<int>> verticalOrder(TreeNode* root) {
        throw logic_error("TODO");
    }

    // L3. L3. Like verticalOrder, but nodes in the same row and column are sorted by value.
    vector<vector<int>> verticalTraversal(TreeNode* root) {
        throw logic_error("TODO");
    }
};
