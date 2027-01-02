// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { long long val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };

class Solution {
public:
    // L1, L2. L1 + L2. Turns any binary tree into a string. You choose the format. L2: O(n), no recursion.
    string serialize(TreeNode* root) {
        throw logic_error("TODO");
    }

    // L1. L1 + L2. Rebuilds the tree from the output of `serialize`.
    TreeNode* deserialize(string& data) {
        throw logic_error("TODO");
    }

    // L3. L3. Compact format for a BST: preorder values joined by "," with no null markers ("" for an empty tree).
    string serializeBST(TreeNode* root) {
        throw logic_error("TODO");
    }

    // L3. L3. Rebuilds a BST from the output of `serializeBST`, in O(n).
    TreeNode* deserializeBST(string& data) {
        throw logic_error("TODO");
    }
};
