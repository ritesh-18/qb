// Kth Smallest Element in a BST. (L3 OrderStatisticTree is not available in C++.)
// L1/L2 kthSmallest: iterative in-order walk, stopping at the k-th node. O(h + k) time, O(h) space.

class Solution {
public:
    long long kthSmallest(TreeNode* root, int k) {
        if (k < 1) throw RangeError("k must be a positive integer, got " + to_string(k));
        vector<TreeNode*> stack;
        int remaining = k;
        for (TreeNode* node = root; node || !stack.empty();) {
            while (node) {
                stack.push_back(node);
                node = node->left;
            }
            TreeNode* top = stack.back();
            stack.pop_back();
            if (--remaining == 0) return top->val;
            node = top->right;
        }
        throw RangeError("k = " + to_string(k) + " is larger than the number of nodes");
    }
};
