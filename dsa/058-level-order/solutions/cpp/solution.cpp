// Binary Tree Level Order Traversal (BFS one level at a time).
// L1/L2 levelOrder: O(n) time, O(width) extra space, no recursion.
// L3 zigzagLevelOrder: the same levels with every odd level reversed. O(n).

namespace {

vector<vector<long long>> levels(TreeNode* root) {
    vector<vector<long long>> result;
    vector<TreeNode*> level, next;
    if (root) level.push_back(root);
    while (!level.empty()) {
        vector<long long> values;
        values.reserve(level.size());
        next.clear();
        for (TreeNode* node : level) {
            values.push_back(node->val);
            if (node->left) next.push_back(node->left);
            if (node->right) next.push_back(node->right);
        }
        result.push_back(move(values));
        swap(level, next);
    }
    return result;
}

}  // namespace

class Solution {
public:
    vector<vector<long long>> levelOrder(TreeNode* root) {
        return levels(root);
    }

    vector<vector<int>> zigzagLevelOrder(TreeNode* root) {
        vector<vector<int>> result;
        for (auto& level : levels(root)) result.emplace_back(level.begin(), level.end());  // L3 values fit in an int
        for (size_t i = 1; i < result.size(); i += 2) reverse(result[i].begin(), result[i].end());
        return result;
    }
};
