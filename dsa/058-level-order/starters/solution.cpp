// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { long long val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };

class Solution {
public:
    // L1, L2. L1 + L2. Values level by level, each level left to right. L2: O(n), works for 100,000-deep and very wide trees.
    vector<vector<long long>> levelOrder(TreeNode* root) {
        throw logic_error("TODO");
    }

    // L3. L3. Like levelOrder, but level 0 goes left to right, level 1 right to left, and so on.
    vector<vector<int>> zigzagLevelOrder(TreeNode* root) {
        throw logic_error("TODO");
    }
};
