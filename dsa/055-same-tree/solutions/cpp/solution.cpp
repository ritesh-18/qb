// Same Tree.
// L1/L2 isSameTree: compare (p, q) pairs from an explicit stack. O(n) time, O(h) space, no recursion.
// L3 flipEquiv: values are unique, so at each pair the left children's values decide whether the
//    children line up straight or crossed. O(n).

class Solution {
public:
    bool isSameTree(TreeNode* p, TreeNode* q) {
        vector<pair<TreeNode*, TreeNode*>> stack{{p, q}};
        while (!stack.empty()) {
            auto [a, b] = stack.back();
            stack.pop_back();
            if (!a && !b) continue;
            if (!a || !b || a->val != b->val) return false;
            stack.push_back({a->left, b->left});
            stack.push_back({a->right, b->right});
        }
        return true;
    }

    bool flipEquiv(TreeNode* p, TreeNode* q) {
        auto valOf = [](TreeNode* n) { return n ? optional<int>(n->val) : nullopt; };
        vector<pair<TreeNode*, TreeNode*>> stack{{p, q}};
        while (!stack.empty()) {
            auto [a, b] = stack.back();
            stack.pop_back();
            if (!a && !b) continue;
            if (!a || !b || a->val != b->val) return false;
            if (valOf(a->left) == valOf(b->left)) {
                stack.push_back({a->left, b->left});
                stack.push_back({a->right, b->right});
            } else {
                stack.push_back({a->left, b->right});
                stack.push_back({a->right, b->left});
            }
        }
        return true;
    }
};
