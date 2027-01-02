// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { int val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };

class Solution {
public:
    // L1, L2. L1 + L2. True if both trees have the same shape and the same value at every position. L2: no recursion.
    bool isSameTree(TreeNode* p, TreeNode* q) {
        throw logic_error("TODO");
    }

    // L3. L3. True if q can be made equal to p by swapping the children of any number of nodes. Values are unique.
    bool flipEquiv(TreeNode* p, TreeNode* q) {
        throw logic_error("TODO");
    }
};
