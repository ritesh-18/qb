// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { long long val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };

class Solution {
public:
    // L1, L2. L1 + L2. LCA of the nodes with values p and q in a BST (both are present). L2: O(h) time, O(1) extra space.
    TreeNode* lcaBST(TreeNode* root, long long p, int q) {
        throw logic_error("TODO");
    }

    // L3. L3. LCA in an ordinary binary tree (not a BST) with unique values. null if p or q is not in the tree.
    TreeNode* lcaBinaryTree(TreeNode* root, int p, int q) {
        throw logic_error("TODO");
    }
};
