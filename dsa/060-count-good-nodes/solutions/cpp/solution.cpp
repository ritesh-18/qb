// Count Good Nodes in Binary Tree.
// L1/L2 goodNodes: iterative DFS carrying the max value above each node. O(n) time, O(h) space.
// L3 goodNodesWithK: iterative DFS with enter/exit events keeps a Fenwick tree over the value ranks of the
//    current root path, so "ancestors strictly greater" = pathSize - count(<= val). O(n log n).

namespace {

struct Fenwick {
    vector<int> tree;
    explicit Fenwick(int n) : tree(n + 1, 0) {}
    void add(int i, int delta) {
        for (; i < (int)tree.size(); i += i & -i) tree[i] += delta;
    }
    int prefix(int i) const {
        int s = 0;
        for (; i > 0; i -= i & -i) s += tree[i];
        return s;
    }
};

}  // namespace

class Solution {
public:
    int goodNodes(TreeNode* root) {
        if (!root) return 0;
        int count = 0;
        vector<pair<TreeNode*, long long>> stack{{root, root->val}};
        while (!stack.empty()) {
            auto [node, maxAbove] = stack.back();
            stack.pop_back();
            if (node->val >= maxAbove) count++;
            long long nextMax = max(maxAbove, node->val);
            if (node->left) stack.push_back({node->left, nextMax});
            if (node->right) stack.push_back({node->right, nextMax});
        }
        return count;
    }

    int goodNodesWithK(TreeNode* root, int k) {
        if (k < 0) throw RangeError("k must be a non-negative integer, got " + to_string(k));
        if (!root) return 0;
        vector<long long> values;
        vector<TreeNode*> walk{root};
        while (!walk.empty()) {
            TreeNode* node = walk.back();
            walk.pop_back();
            values.push_back(node->val);
            if (node->left) walk.push_back(node->left);
            if (node->right) walk.push_back(node->right);
        }
        sort(values.begin(), values.end());
        values.erase(unique(values.begin(), values.end()), values.end());
        auto rankOf = [&](long long v) { return int(lower_bound(values.begin(), values.end(), v) - values.begin()) + 1; };

        Fenwick fenwick(values.size());
        int pathSize = 0, count = 0;
        vector<pair<TreeNode*, bool>> stack{{root, false}};  // (node, is this the exit event?)
        while (!stack.empty()) {
            auto [node, exit] = stack.back();
            stack.pop_back();
            int r = rankOf(node->val);
            if (exit) {
                fenwick.add(r, -1);
                pathSize--;
                continue;
            }
            if (pathSize - fenwick.prefix(r) <= k) count++;
            fenwick.add(r, 1);
            pathSize++;
            stack.push_back({node, true});
            if (node->right) stack.push_back({node->right, false});
            if (node->left) stack.push_back({node->left, false});
        }
        return count;
    }
};
