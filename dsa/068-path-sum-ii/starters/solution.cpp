// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct TreeNode { long long val; TreeNode* left; TreeNode* right; TreeNode(val, left, right); };

class Solution {
public:
    // L1, L2. L1 + L2. Every root-to-leaf path whose values add up to `target`, left to right. L2: O(n + output), no recursion.
    vector<vector<int>> pathSum(TreeNode* root, int target) {
        throw logic_error("TODO");
    }

    // L3. L3. How many downward paths (any start node, any end node below it) add up to `target`.
    long long countPathSums(TreeNode* root, int target) {
        throw logic_error("TODO");
    }
};
