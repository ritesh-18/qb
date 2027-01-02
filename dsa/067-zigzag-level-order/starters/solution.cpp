// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { int val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };
//   struct NaryNode { int val; vector<NaryNode*> children; NaryNode(val, children); };

class Solution {
public:
    // L1, L2. L1 + L2. Level order, alternating left→right and right→left, starting left→right. L2: O(n).
    vector<vector<int>> zigzagLevelOrder(TreeNode* root) {
        throw logic_error("TODO");
    }

    // L3. L3. The same zigzag for an N-ary tree.
    vector<vector<int>> zigzagNary(NaryNode* root) {
        throw logic_error("TODO");
    }
};
