// Maximum Depth of Binary Tree (level-order BFS).
// L1/L2 maxDepth: count the levels. O(n) time, O(width) space, no recursion.
// L3 minDepth: BFS that stops at the first leaf (a node with no children). O(nodes above that leaf).

class Solution {
public:
    int maxDepth(TreeNode* root) {
        if (!root) return 0;
        vector<TreeNode*> level{root}, next;
        int depth = 0;
        while (!level.empty()) {
            depth++;
            next.clear();
            for (TreeNode* node : level) {
                if (node->left) next.push_back(node->left);
                if (node->right) next.push_back(node->right);
            }
            swap(level, next);
        }
        return depth;
    }

    int minDepth(TreeNode* root) {
        if (!root) return 0;
        vector<TreeNode*> level{root}, next;
        for (int depth = 1;; depth++) {
            next.clear();
            for (TreeNode* node : level) {
                if (!node->left && !node->right) return depth;
                if (node->left) next.push_back(node->left);
                if (node->right) next.push_back(node->right);
            }
            swap(level, next);
        }
    }
};
