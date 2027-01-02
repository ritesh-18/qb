// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { int val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };

class Solution {
public:
    // L1, L2. L1 + L2. Mirrors the tree in place (swap every node's children) and returns the same root. L2: no recursion.
    TreeNode* invertTree(TreeNode* root) {
        throw logic_error("TODO");
    }

    // L3. L3. Returns a NEW mirrored tree. The input must not change.
    TreeNode* invertedCopy(TreeNode* root) {
        throw logic_error("TODO");
    }

    // L3. L3. True if the tree is a mirror image of itself around its centre.
    bool isSymmetric(TreeNode* root) {
        throw logic_error("TODO");
    }
};
