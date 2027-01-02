// Invert Binary Tree. All iterative, with an explicit stack.
// L1/L2 invertTree: pop a node, swap its children, push them. O(n) time, O(h) space.
// L3 invertedCopy: walk (original, copy) pairs, attaching each original child on the opposite side of
//    the copy. O(n). isSymmetric: compare (left, right) pairs outer-to-outer and inner-to-inner. O(n).

class Solution {
public:
    TreeNode* invertTree(TreeNode* root) {
        vector<TreeNode*> stack;
        if (root) stack.push_back(root);
        while (!stack.empty()) {
            TreeNode* node = stack.back();
            stack.pop_back();
            swap(node->left, node->right);
            if (node->left) stack.push_back(node->left);
            if (node->right) stack.push_back(node->right);
        }
        return root;
    }

    TreeNode* invertedCopy(TreeNode* root) {
        if (!root) return nullptr;
        TreeNode* copyRoot = new TreeNode(root->val);
        vector<pair<TreeNode*, TreeNode*>> stack{{root, copyRoot}};
        while (!stack.empty()) {
            auto [orig, copy] = stack.back();
            stack.pop_back();
            if (orig->right) {
                copy->left = new TreeNode(orig->right->val);
                stack.push_back({orig->right, copy->left});
            }
            if (orig->left) {
                copy->right = new TreeNode(orig->left->val);
                stack.push_back({orig->left, copy->right});
            }
        }
        return copyRoot;
    }

    bool isSymmetric(TreeNode* root) {
        if (!root) return true;
        vector<pair<TreeNode*, TreeNode*>> stack{{root->left, root->right}};
        while (!stack.empty()) {
            auto [a, b] = stack.back();
            stack.pop_back();
            if (!a && !b) continue;
            if (!a || !b || a->val != b->val) return false;
            stack.push_back({a->left, b->right});
            stack.push_back({a->right, b->left});
        }
        return true;
    }
};
