// Binary Tree Maximum Path Sum.
// Children-first pass computing gain(n) = best downward path sum starting at n (negative child gains are
// dropped) and which child it continues into; the best path through n is val + both positive gains.
// L1/L2 maxPathSum: O(n) time, O(n) space, no recursion.
// L3 maxPathNodes: from the best top node, walk down each side along the recorded children. O(n).

namespace {

struct Analysis {
    long long bestSum = LLONG_MIN;
    TreeNode* top = nullptr;                   // highest node of the best path
    unordered_map<TreeNode*, long long> gain;  // best downward path sum starting at the node
    unordered_map<TreeNode*, TreeNode*> next;  // the child that downward path continues into
};

Analysis analyse(TreeNode* root) {
    if (!root) throw RangeError("the tree is empty");
    vector<TreeNode*> order, stack{root};
    while (!stack.empty()) {
        TreeNode* n = stack.back();
        stack.pop_back();
        order.push_back(n);
        if (n->left) stack.push_back(n->left);
        if (n->right) stack.push_back(n->right);
    }
    Analysis a;
    a.top = root;
    for (int i = (int)order.size() - 1; i >= 0; i--) {  // children before parents
        TreeNode* n = order[i];
        long long gl = n->left ? max(0LL, a.gain[n->left]) : 0;
        long long gr = n->right ? max(0LL, a.gain[n->right]) : 0;
        long long through = n->val + gl + gr;
        if (through > a.bestSum) {
            a.bestSum = through;
            a.top = n;
        }
        if (gl >= gr && gl > 0) {
            a.gain[n] = n->val + gl;
            a.next[n] = n->left;
        } else if (gr > 0) {
            a.gain[n] = n->val + gr;
            a.next[n] = n->right;
        } else {
            a.gain[n] = n->val;
            a.next[n] = nullptr;
        }
    }
    return a;
}

}  // namespace

class Solution {
public:
    long long maxPathSum(TreeNode* root) { return analyse(root).bestSum; }

    vector<TreeNode*> maxPathNodes(TreeNode* root) {
        Analysis a = analyse(root);
        auto down = [&](TreeNode* start) {
            vector<TreeNode*> out;
            if (!start || a.gain[start] <= 0) return out;
            for (TreeNode* n = start; n; n = a.next[n]) out.push_back(n);
            return out;
        };
        vector<TreeNode*> path = down(a.top->left);
        reverse(path.begin(), path.end());
        path.push_back(a.top);
        for (TreeNode* n : down(a.top->right)) path.push_back(n);
        return path;
    }
};
