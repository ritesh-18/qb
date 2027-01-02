// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { long long val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };
//
// Note: L3 is TypeScript/JavaScript-only in C++ for now (OrderStatisticTree: its constructor uses a lazy iterator/generator).

class Solution {
public:
    // L1, L2, L3. L1 + L2. The k-th smallest value (1-indexed). RangeError if k is not an integer in [1, n]. L2: O(h + k), no recursion.
    long long kthSmallest(TreeNode* root, int k) {
        throw logic_error("TODO");
    }
};
