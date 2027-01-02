// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { int val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };

class Solution {
public:
    // L1, L2. L1 + L2. Number of nodes on the longest root-to-leaf path (0 for an empty tree). L2: no recursion.
    int maxDepth(TreeNode* root) {
        throw logic_error("TODO");
    }

    // L3. L3. Number of nodes on the SHORTEST root-to-leaf path (0 for an empty tree). Stop early when you can.
    int minDepth(TreeNode* root) {
        throw logic_error("TODO");
    }
};
