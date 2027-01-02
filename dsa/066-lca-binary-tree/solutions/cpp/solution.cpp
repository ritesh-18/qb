// Lowest Common Ancestor of a Binary Tree (nodes compared by reference).
// L1 lowestCommonAncestor: iterative DFS recording parents until p and q are found; collect p's
//    ancestors, walk up from q to the first shared one. O(n) time and space.
// L2 LCAIndex: BFS ids, depths and binary-lifting tables up[j][i] = 2^j-th ancestor. Build O(n log n);
//    query O(log n): lift the deeper node, then lift both while their ancestors differ.
// L3 lcaOfNodes: children-first pass counting targets per subtree; the first node whose count reaches
//    the number of distinct targets is the lowest. O(n).

class Solution {
public:
    TreeNode* lowestCommonAncestor(TreeNode* root, TreeNode* p, TreeNode* q) {
        unordered_map<TreeNode*, TreeNode*> parent;
        if (root) parent[root] = nullptr;
        vector<TreeNode*> stack;
        if (root) stack.push_back(root);
        while (!stack.empty() && !(parent.count(p) && parent.count(q))) {
            TreeNode* node = stack.back();
            stack.pop_back();
            for (TreeNode* child : {node->left, node->right})
                if (child) {
                    parent[child] = node;
                    stack.push_back(child);
                }
        }
        if (!parent.count(p) || !parent.count(q)) throw RangeError("p and q must both be in the tree");
        unordered_set<TreeNode*> ancestors;
        for (TreeNode* cur = p; cur; cur = parent[cur]) ancestors.insert(cur);
        for (TreeNode* cur = q; cur; cur = parent[cur])
            if (ancestors.count(cur)) return cur;
        throw RangeError("p and q must both be in the tree");
    }

    TreeNode* lcaOfNodes(TreeNode* root, vector<TreeNode*>& nodes) {
        unordered_set<TreeNode*> targets(nodes.begin(), nodes.end());
        if (!root || targets.empty()) return nullptr;
        vector<TreeNode*> order, stack{root};
        while (!stack.empty()) {
            TreeNode* n = stack.back();
            stack.pop_back();
            order.push_back(n);
            if (n->left) stack.push_back(n->left);
            if (n->right) stack.push_back(n->right);
        }
        unordered_map<TreeNode*, size_t> count;
        for (int i = (int)order.size() - 1; i >= 0; i--) {  // children before parents
            TreeNode* n = order[i];
            size_t c = targets.count(n) + (n->left ? count[n->left] : 0) + (n->right ? count[n->right] : 0);
            if (c == targets.size()) return n;
            count[n] = c;
        }
        return nullptr;  // some target is not in the tree
    }
};

class LCAIndex {
    unordered_map<TreeNode*, int> id;
    vector<TreeNode*> nodes;
    vector<int> depth;
    vector<vector<int>> up;  // up[j][i] = 2^j-th ancestor of node i, or -1

public:
    LCAIndex(TreeNode* root) {
        vector<int> parent;
        auto add = [&](TreeNode* node, int parentId, int d) {
            id[node] = nodes.size();
            nodes.push_back(node);
            depth.push_back(d);
            parent.push_back(parentId);
        };
        if (root) {
            add(root, -1, 0);
            for (size_t h = 0; h < nodes.size(); h++)
                for (TreeNode* c : {nodes[h]->left, nodes[h]->right})
                    if (c) add(c, h, depth[h] + 1);
        }
        int size = nodes.size(), levels = 1;
        while ((1 << levels) < size) levels++;
        up.push_back(move(parent));
        for (int j = 1; j < levels; j++) {
            const vector<int>& prev = up[j - 1];
            vector<int> cur(size);
            for (int i = 0; i < size; i++) cur[i] = prev[i] == -1 ? -1 : prev[prev[i]];
            up.push_back(move(cur));
        }
    }

    TreeNode* query(TreeNode* p, TreeNode* q) {
        auto pa = id.find(p), qb = id.find(q);
        if (pa == id.end() || qb == id.end()) return nullptr;
        int a = pa->second, b = qb->second;
        if (depth[a] < depth[b]) swap(a, b);
        for (int j = 0, diff = depth[a] - depth[b]; diff > 0; j++, diff >>= 1)
            if (diff & 1) a = up[j][a];
        if (a == b) return nodes[a];
        for (int j = (int)up.size() - 1; j >= 0; j--)
            if (up[j][a] != up[j][b]) {
                a = up[j][a];
                b = up[j][b];
            }
        return nodes[up[0][a]];
    }
};
