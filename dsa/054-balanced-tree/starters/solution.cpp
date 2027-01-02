// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { int val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };

class Solution {
public:
    // L1, L2. L1 + L2. True if, at every node, the heights of the two subtrees differ by at most 1. L2: O(n), no recursion.
    bool isBalanced(TreeNode* root) {
        throw logic_error("TODO");
    }

    // L3. L3. Given a binary SEARCH tree, return a height-balanced BST with the same values (as short as possible).
    TreeNode* balanceBST(TreeNode* root) {
        throw logic_error("TODO");
    }
};
