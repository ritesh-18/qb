// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { int val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };

class Solution {
public:
    // L1, L2, L3. L1 + L2. Rebuilds the tree from its preorder and inorder traversals (distinct values). L2: O(n), no recursion.
    TreeNode* buildTree(vector<int>& preorder, vector<int>& inorder) {
        throw logic_error("TODO");
    }

    // L3. L3. Rebuilds the tree from its postorder and inorder traversals (distinct values).
    TreeNode* buildTreeFromPostIn(vector<int>& postorder, vector<int>& inorder) {
        throw logic_error("TODO");
    }
};
