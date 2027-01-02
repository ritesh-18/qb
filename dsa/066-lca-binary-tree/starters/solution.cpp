// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { int val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };

class Solution {
public:
    // L1. L1. Lowest common ancestor of nodes p and q (compared by reference). Both are guaranteed to be in the tree.
    TreeNode* lowestCommonAncestor(TreeNode* root, TreeNode* p, TreeNode* q) {
        throw logic_error("TODO");
    }

    // L3. L3. LCA of every node in `nodes`. Null if the list is empty or any node is not in the tree.
    TreeNode* lcaOfNodes(TreeNode* root, vector<TreeNode*>& nodes) {
        throw logic_error("TODO");
    }
};

// L2. L2. Preprocess once, then answer many LCA queries in O(log n) each.
class LCAIndex {
public:
    LCAIndex(TreeNode* root) {
    }

    // The LCA of p and q, or null if either node is not in the tree.
    TreeNode* query(TreeNode* p, TreeNode* q) {
        throw logic_error("TODO");
    }
};
