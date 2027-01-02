// Diameter of Binary Tree.
// Iterative post-order: visit nodes children-first and record each node's height (nodes on the longest
// downward path) and which child that path goes through.
// L1/L2 diameterOfBinaryTree: max over nodes of height(left) + height(right). O(n), no recursion.
// L3 diameterPath: at the best "bend" node, walk down both sides along the recorded children. O(n).

namespace {

struct Info {
    int height;      // nodes on the longest downward path starting here
    TreeNode* down;  // the child that path goes through
};

struct Heights {
    vector<TreeNode*> order;  // children before parents
    unordered_map<TreeNode*, Info> info;

    int of(TreeNode* n) const { return n ? info.at(n).height : 0; }
};

Heights heights(TreeNode* root) {
    Heights h;
    vector<TreeNode*> stack;
    if (root) stack.push_back(root);
    while (!stack.empty()) {
        TreeNode* node = stack.back();
        stack.pop_back();
        h.order.push_back(node);
        if (node->left) stack.push_back(node->left);
        if (node->right) stack.push_back(node->right);
    }
    reverse(h.order.begin(), h.order.end());
    h.info.reserve(h.order.size());
    for (TreeNode* node : h.order) {
        int l = h.of(node->left), r = h.of(node->right);
        h.info[node] = {1 + max(l, r), l >= r ? node->left : node->right};
    }
    return h;
}

}  // namespace

class Solution {
public:
    int diameterOfBinaryTree(TreeNode* root) {
        Heights h = heights(root);
        int best = 0;
        for (TreeNode* node : h.order) best = max(best, h.of(node->left) + h.of(node->right));
        return best;
    }

    vector<int> diameterPath(TreeNode* root) {
        if (!root) return {};
        Heights h = heights(root);
        TreeNode* bend = root;
        int best = -1;
        for (TreeNode* node : h.order) {
            int len = h.of(node->left) + h.of(node->right);
            if (len > best) {
                best = len;
                bend = node;
            }
        }
        auto walk = [&](TreeNode* start) {
            vector<int> vals;
            for (TreeNode* cur = start; cur; cur = h.info.at(cur).down) vals.push_back(cur->val);
            return vals;
        };
        vector<int> path = walk(bend->left);
        reverse(path.begin(), path.end());
        path.push_back(bend->val);
        for (int v : walk(bend->right)) path.push_back(v);
        return path;
    }
};
