// Validate Binary Search Tree.
// L1/L2 isValidBST: iterative in-order walk; values must strictly increase. O(n) time, O(h) space.
// L3 largestBSTSubtree: children-first pass computing (isBST, size, min, max) for every subtree; a node
//    is a BST root when both children are and left.max < val < right.min. O(n), no recursion.

namespace {

struct Info {
    bool isBST;
    int size;
    long long min, max;
};

}  // namespace

class Solution {
public:
    bool isValidBST(TreeNode* root) {
        vector<TreeNode*> stack;
        optional<long long> prev;
        for (TreeNode* node = root; node || !stack.empty();) {
            while (node) {
                stack.push_back(node);
                node = node->left;
            }
            TreeNode* top = stack.back();
            stack.pop_back();
            if (prev && top->val <= *prev) return false;
            prev = top->val;
            node = top->right;
        }
        return true;
    }

    int largestBSTSubtree(TreeNode* root) {
        vector<TreeNode*> order, stack;
        if (root) stack.push_back(root);
        while (!stack.empty()) {
            TreeNode* node = stack.back();
            stack.pop_back();
            order.push_back(node);
            if (node->left) stack.push_back(node->left);
            if (node->right) stack.push_back(node->right);
        }
        const Info empty{true, 0, LLONG_MAX, LLONG_MIN};
        unordered_map<TreeNode*, Info> info;
        info.reserve(order.size());
        auto of = [&](TreeNode* n) { return n ? info[n] : empty; };
        int best = 0;
        for (int i = (int)order.size() - 1; i >= 0; i--) {  // children before parents
            TreeNode* node = order[i];
            Info l = of(node->left), r = of(node->right);
            if (l.isBST && r.isBST && l.max < node->val && node->val < r.min) {
                int size = l.size + r.size + 1;
                best = max(best, size);
                info[node] = {true, size, min<long long>(l.min, node->val), max<long long>(r.max, node->val)};
            } else {
                info[node] = {false, 0, 0, 0};
            }
        }
        return best;
    }
};
