// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { int val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };

class Solution {
public:
    // L1, L2. L1 + L2. True if some node of `root`, together with ALL its descendants, is the same tree as `sub`. L2: O(n + m).
    bool isSubtree(TreeNode* root, TreeNode* sub) {
        throw logic_error("TODO");
    }

    // L3. L3. One root node for every subtree shape (shape + values) that appears two or more times. Any order.
    vector<TreeNode*> findDuplicateSubtrees(TreeNode* root) {
        throw logic_error("TODO");
    }
};
