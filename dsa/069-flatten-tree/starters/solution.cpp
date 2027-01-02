// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { int val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };

class Solution {
public:
    // L1, L2. L1 + L2. Flattens the tree in place into a "linked list" in preorder, using `right` as next and `left = null`. L2: O(1) extra space.
    void flatten(TreeNode* root) {
        throw logic_error("TODO");
    }

    // L3. L3. Turns a BST into a sorted, circular, doubly linked list in place (left = prev, right = next). Returns the smallest node.
    TreeNode* treeToDoublyList(TreeNode* root) {
        throw logic_error("TODO");
    }
};
