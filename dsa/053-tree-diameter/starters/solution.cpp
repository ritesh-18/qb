// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { int val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };

class Solution {
public:
    // L1, L2. L1 + L2. Number of EDGES on the longest path between any two nodes. L2: O(n), no recursion.
    int diameterOfBinaryTree(TreeNode* root) {
        throw logic_error("TODO");
    }

    // L3. L3. The values along one longest path, from one end to the other ([] for an empty tree).
    vector<int> diameterPath(TreeNode* root) {
        throw logic_error("TODO");
    }
};
