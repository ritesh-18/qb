// Lowest Common Ancestor.
// L1/L2 lcaBST: walk down from the root; the first node with lo <= val <= hi is the LCA.
//    O(h) time, O(1) space.
// L3 lcaBinaryTree: iterative DFS recording parents until both nodes are found, then collect p's
//    ancestors and walk up from q to the first shared one. O(n) time and space.

class Solution {
public:
    TreeNode* lcaBST(TreeNode* root, long long p, int q) {
        long long lo = min<long long>(p, q), hi = max<long long>(p, q);
        for (TreeNode* cur = root; cur;) {
            if (hi < cur->val) cur = cur->left;
            else if (lo > cur->val) cur = cur->right;
            else return cur;
        }
        return nullptr;
    }

    TreeNode* lcaBinaryTree(TreeNode* root, int p, int q) {
        if (!root) return nullptr;
        unordered_map<TreeNode*, TreeNode*> parent{{root, nullptr}};
        TreeNode *pNode = nullptr, *qNode = nullptr;
        vector<TreeNode*> stack{root};
        while (!stack.empty() && (!pNode || !qNode)) {
            TreeNode* node = stack.back();
            stack.pop_back();
            if (node->val == p) pNode = node;
            if (node->val == q) qNode = node;
            for (TreeNode* child : {node->left, node->right})
                if (child) {
                    parent[child] = node;
                    stack.push_back(child);
                }
        }
        if (!pNode || !qNode) return nullptr;
        unordered_set<TreeNode*> ancestors;
        for (TreeNode* cur = pNode; cur; cur = parent[cur]) ancestors.insert(cur);
        for (TreeNode* cur = qNode; cur; cur = parent[cur])
            if (ancestors.count(cur)) return cur;
        return nullptr;  // unreachable: the root is an ancestor of both
    }
};
