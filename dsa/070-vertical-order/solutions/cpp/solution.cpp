// Binary Tree Vertical Order Traversal.
// BFS carrying (column, row): BFS order is already top to bottom, left to right within a column, and
// columns are contiguous, so group into a vector indexed by column - minCol.
// L1/L2 verticalOrder: O(n) time, no recursion.
// L3 verticalTraversal: inside each column, stable-sort by (row, value). O(n log n).

namespace {

struct Entry {
    int col, row, val;
};

// BFS entries plus the column range.
vector<Entry> bfs(TreeNode* root, int& minCol, int& maxCol) {
    vector<Entry> entries;
    minCol = 0;
    maxCol = -1;
    if (!root) return entries;
    maxCol = 0;
    vector<pair<TreeNode*, Entry>> queue{{root, {0, 0, root->val}}};
    for (size_t h = 0; h < queue.size(); h++) {
        auto [n, e] = queue[h];
        minCol = min(minCol, e.col);
        maxCol = max(maxCol, e.col);
        entries.push_back(e);
        if (n->left) queue.push_back({n->left, {e.col - 1, e.row + 1, n->left->val}});
        if (n->right) queue.push_back({n->right, {e.col + 1, e.row + 1, n->right->val}});
    }
    return entries;
}

}  // namespace

class Solution {
public:
    vector<vector<int>> verticalOrder(TreeNode* root) {
        int minCol, maxCol;
        vector<Entry> entries = bfs(root, minCol, maxCol);
        vector<vector<int>> result(maxCol - minCol + 1);
        for (auto& e : entries) result[e.col - minCol].push_back(e.val);
        return result;
    }

    vector<vector<int>> verticalTraversal(TreeNode* root) {
        int minCol, maxCol;
        vector<Entry> entries = bfs(root, minCol, maxCol);
        vector<vector<Entry>> byCol(maxCol - minCol + 1);
        for (auto& e : entries) byCol[e.col - minCol].push_back(e);
        vector<vector<int>> result;
        for (auto& list : byCol) {
            stable_sort(list.begin(), list.end(),
                        [](const Entry& a, const Entry& b) { return a.row != b.row ? a.row < b.row : a.val < b.val; });
            vector<int> vals;
            for (auto& e : list) vals.push_back(e.val);
            result.push_back(move(vals));
        }
        return result;
    }
};
