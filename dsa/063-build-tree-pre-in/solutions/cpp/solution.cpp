// Construct Binary Tree from Preorder and Inorder Traversal.
// L1/L2 buildTree: one pass over preorder with a stack of nodes still waiting for a right child. While
//    the stack top isn't the next inorder value, each new node is a left child; otherwise pop the matching
//    run and attach it as the right child of the last popped node. O(n) time, O(n) space, no recursion.
// L3 buildTreeFromPostIn: the mirror image, scanning postorder and inorder from the end. O(n).

namespace {

void checkLengths(const vector<int>& a, const vector<int>& b) {
    if (a.size() != b.size())
        throw RangeError("traversals have different lengths: " + to_string(a.size()) + " and " +
                         to_string(b.size()));
}

}  // namespace

class Solution {
public:
    TreeNode* buildTree(vector<int>& preorder, vector<int>& inorder) {
        checkLengths(preorder, inorder);
        if (preorder.empty()) return nullptr;
        TreeNode* root = new TreeNode(preorder[0]);
        vector<TreeNode*> stack{root};
        size_t inIdx = 0;
        for (size_t i = 1; i < preorder.size(); i++) {
            TreeNode* child = new TreeNode(preorder[i]);
            TreeNode* parent = stack.back();
            if (parent->val != inorder[inIdx]) {
                parent->left = child;
            } else {
                while (!stack.empty() && stack.back()->val == inorder[inIdx]) {
                    parent = stack.back();
                    stack.pop_back();
                    inIdx++;
                }
                parent->right = child;
            }
            stack.push_back(child);
        }
        return root;
    }

    TreeNode* buildTreeFromPostIn(vector<int>& postorder, vector<int>& inorder) {
        checkLengths(postorder, inorder);
        int n = postorder.size();
        if (n == 0) return nullptr;
        TreeNode* root = new TreeNode(postorder[n - 1]);
        vector<TreeNode*> stack{root};
        int inIdx = n - 1;
        for (int i = n - 2; i >= 0; i--) {
            TreeNode* child = new TreeNode(postorder[i]);
            TreeNode* parent = stack.back();
            if (parent->val != inorder[inIdx]) {
                parent->right = child;
            } else {
                while (!stack.empty() && stack.back()->val == inorder[inIdx]) {
                    parent = stack.back();
                    stack.pop_back();
                    inIdx--;
                }
                parent->left = child;
            }
            stack.push_back(child);
        }
        return root;
    }
};
