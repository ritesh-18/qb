// Binary Tree Right Side View (BFS by level).
// L1/L2 rightSideView: the last node of each level. O(n) time, O(width) space, no recursion.
// L3 verticalOrder: BFS carrying each node's column (BFS gives top-to-bottom, left-to-right order within
//    a column); columns are contiguous, so shift them into a vector. O(n).

class Solution {
public:
    vector<int> rightSideView(TreeNode* root) {
        vector<int> view;
        vector<TreeNode*> level, next;
        if (root) level.push_back(root);
        while (!level.empty()) {
            view.push_back(level.back()->val);
            next.clear();
            for (TreeNode* node : level) {
                if (node->left) next.push_back(node->left);
                if (node->right) next.push_back(node->right);
            }
            swap(level, next);
        }
        return view;
    }

    vector<vector<int>> verticalOrder(TreeNode* root) {
        if (!root) return {};
        vector<pair<TreeNode*, int>> queue{{root, 0}};
        int minCol = 0, maxCol = 0;
        for (size_t head = 0; head < queue.size(); head++) {
            auto [node, col] = queue[head];
            minCol = min(minCol, col);
            maxCol = max(maxCol, col);
            if (node->left) queue.push_back({node->left, col - 1});
            if (node->right) queue.push_back({node->right, col + 1});
        }
        vector<vector<int>> result(maxCol - minCol + 1);
        for (auto& [node, col] : queue) result[col - minCol].push_back(node->val);
        return result;
    }
};
