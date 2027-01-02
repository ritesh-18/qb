// Flatten Binary Tree to Linked List.
// L1/L2 flatten: Morris-style; for a node with a left subtree, hang the right subtree off the left
//    subtree's rightmost node, then move the left subtree to the right. O(n) time, O(1) extra space.
// L3 treeToDoublyList: iterative in-order walk linking each node to its predecessor, then close the
//    circle. O(n) time, O(h) space.

class Solution {
public:
    void flatten(TreeNode* root) {
        for (TreeNode* cur = root; cur; cur = cur->right) {
            if (cur->left) {
                TreeNode* pre = cur->left;
                while (pre->right) pre = pre->right;
                pre->right = cur->right;
                cur->right = cur->left;
                cur->left = nullptr;
            }
        }
    }

    TreeNode* treeToDoublyList(TreeNode* root) {
        if (!root) return nullptr;
        vector<TreeNode*> stack;
        TreeNode *first = nullptr, *prev = nullptr;
        for (TreeNode* node = root; node || !stack.empty();) {
            while (node) {
                stack.push_back(node);
                node = node->left;
            }
            TreeNode* cur = stack.back();
            stack.pop_back();
            node = cur->right;  // read before cur->right is overwritten
            if (!prev) first = cur;
            else {
                prev->right = cur;
                cur->left = prev;
            }
            prev = cur;
        }
        first->left = prev;
        prev->right = first;
        return first;
    }
};
