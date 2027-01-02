// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { long long val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };

class Solution {
public:
    // L1, L2. L1 + L2. Count nodes whose value is >= every value on the path from the root to them. L2: O(n), no recursion.
    int goodNodes(TreeNode* root) {
        throw logic_error("TODO");
    }

    // L3. L3. Count nodes that have AT MOST k ancestors with a strictly greater value.
    // k = 0 is the same as goodNodes. Throws RangeError if k is negative or not an integer.
    int goodNodesWithK(TreeNode* root, int k) {
        throw logic_error("TODO");
    }
};
