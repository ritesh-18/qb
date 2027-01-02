// Binary Tree Zigzag Level Order Traversal.
// Both levels: BFS one level at a time, writing each value straight into its mirrored slot on
// right-to-left levels (no reversing). O(n) time, O(width) extra space.

namespace {

template <class Node, class Children>
vector<vector<int>> zigzag(Node* root, Children childrenOf) {
    vector<vector<int>> result;
    if (!root) return result;
    vector<Node*> level{root}, next;
    bool leftToRight = true;
    while (!level.empty()) {
        int width = level.size();
        vector<int> values(width);
        next.clear();
        for (int i = 0; i < width; i++) {
            values[leftToRight ? i : width - 1 - i] = level[i]->val;
            childrenOf(level[i], next);
        }
        result.push_back(move(values));
        swap(level, next);
        leftToRight = !leftToRight;
    }
    return result;
}

}  // namespace

class Solution {
public:
    vector<vector<int>> zigzagLevelOrder(TreeNode* root) {
        return zigzag(root, [](TreeNode* n, vector<TreeNode*>& out) {
            if (n->left) out.push_back(n->left);
            if (n->right) out.push_back(n->right);
        });
    }

    vector<vector<int>> zigzagNary(NaryNode* root) {
        return zigzag(root, [](NaryNode* n, vector<NaryNode*>& out) {
            for (NaryNode* c : n->children)
                if (c) out.push_back(c);
        });
    }
};
