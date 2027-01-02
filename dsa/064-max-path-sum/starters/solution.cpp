// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { int val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };

class Solution {
public:
    // L1, L2. L1 + L2. The largest sum of any path (at least one node). RangeError for an empty tree. L2: O(n), no recursion.
    long long maxPathSum(TreeNode* root) {
        throw logic_error("TODO");
    }

    // L3. L3. The nodes of one best path, in order from one end to the other. RangeError for an empty tree.
    vector<TreeNode*> maxPathNodes(TreeNode* root) {
        throw logic_error("TODO");
    }
};
