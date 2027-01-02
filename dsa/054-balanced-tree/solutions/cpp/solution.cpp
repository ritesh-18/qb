// Balanced Binary Tree.
// L1/L2 isBalanced: iterative post-order (reverse of a root-first DFS order) computing heights, failing
//    as soon as a node's subtrees differ by more than 1. O(n) time, O(n) space, no recursion.
// L3 balanceBST: iterative in-order walk gives the values sorted; build from the middle outwards
//    (depth is O(log n), so recursion is safe here). O(n).

namespace {

TreeNode* build(const vector<int>& sorted, int lo, int hi) {
    if (lo > hi) return nullptr;
    int mid = lo + (hi - lo) / 2;
    return new TreeNode(sorted[mid], build(sorted, lo, mid - 1), build(sorted, mid + 1, hi));
}

}  // namespace

class Solution {
public:
    bool isBalanced(TreeNode* root) {
        vector<TreeNode*> order, stack;
        if (root) stack.push_back(root);
        while (!stack.empty()) {
            TreeNode* node = stack.back();
            stack.pop_back();
            order.push_back(node);
            if (node->left) stack.push_back(node->left);
            if (node->right) stack.push_back(node->right);
        }
        unordered_map<TreeNode*, int> height;
        height.reserve(order.size());
        auto h = [&](TreeNode* n) { return n ? height[n] : 0; };
        for (int i = (int)order.size() - 1; i >= 0; i--) {  // children before parents
            TreeNode* node = order[i];
            int l = h(node->left), r = h(node->right);
            if (abs(l - r) > 1) return false;
            height[node] = 1 + max(l, r);
        }
        return true;
    }

    TreeNode* balanceBST(TreeNode* root) {
        vector<int> sorted;
        vector<TreeNode*> stack;
        for (TreeNode* cur = root; cur || !stack.empty();) {
            while (cur) {
                stack.push_back(cur);
                cur = cur->left;
            }
            TreeNode* node = stack.back();
            stack.pop_back();
            sorted.push_back(node->val);
            cur = node->right;
        }
        return build(sorted, 0, (int)sorted.size() - 1);
    }
};
