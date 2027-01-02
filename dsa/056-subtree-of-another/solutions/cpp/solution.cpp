// Subtree of Another Tree.
// L1/L2 isSubtree: serialise both trees in pre-order with explicit null markers (so a match is a whole
//    subtree), then KMP-search sub's sequence in root's. O(n + m) time and space, no recursion.
// L3 findDuplicateSubtrees: children-first order; give each distinct (val, leftId, rightId) an integer
//    id, and report a node the second time its id appears. O(n) expected.

namespace {

using Token = optional<int>;  // nullopt marks a missing child

vector<Token> serialize(TreeNode* root) {
    vector<Token> out;
    vector<TreeNode*> stack{root};
    while (!stack.empty()) {
        TreeNode* node = stack.back();
        stack.pop_back();
        if (!node) {
            out.push_back(nullopt);
            continue;
        }
        out.push_back(node->val);
        stack.push_back(node->right);  // left is popped first
        stack.push_back(node->left);
    }
    return out;
}

bool contains(const vector<Token>& text, const vector<Token>& pattern) {
    if (pattern.empty()) return true;
    vector<int> fail(pattern.size(), 0);
    for (size_t i = 1, k = 0; i < pattern.size(); i++) {
        while (k > 0 && pattern[i] != pattern[k]) k = fail[k - 1];
        if (pattern[i] == pattern[k]) k++;
        fail[i] = k;
    }
    for (size_t i = 0, k = 0; i < text.size(); i++) {
        while (k > 0 && text[i] != pattern[k]) k = fail[k - 1];
        if (text[i] == pattern[k]) k++;
        if (k == pattern.size()) return true;
    }
    return false;
}

struct KeyHash {
    size_t operator()(const tuple<int, int, int>& t) const {
        auto [a, b, c] = t;
        return hash<long long>()(((long long)a * 1000003 + b) * 1000003 + c);
    }
};

}  // namespace

class Solution {
public:
    bool isSubtree(TreeNode* root, TreeNode* sub) {
        if (!sub) return true;  // the empty tree is a subtree of every tree
        if (!root) return false;
        return contains(serialize(root), serialize(sub));
    }

    vector<TreeNode*> findDuplicateSubtrees(TreeNode* root) {
        vector<TreeNode*> order, stack;
        if (root) stack.push_back(root);
        while (!stack.empty()) {
            TreeNode* node = stack.back();
            stack.pop_back();
            order.push_back(node);
            if (node->left) stack.push_back(node->left);
            if (node->right) stack.push_back(node->right);
        }
        unordered_map<TreeNode*, int> idOf;
        unordered_map<tuple<int, int, int>, int, KeyHash> idByKey;
        vector<int> seen{0};  // seen[id] = how many times; id 0 means "no child"
        vector<TreeNode*> result;
        for (int i = (int)order.size() - 1; i >= 0; i--) {  // children before parents
            TreeNode* node = order[i];
            int l = node->left ? idOf[node->left] : 0;
            int r = node->right ? idOf[node->right] : 0;
            auto [it, isNew] = idByKey.try_emplace({node->val, l, r}, (int)seen.size());
            if (isNew) seen.push_back(0);
            int id = it->second;
            idOf[node] = id;
            if (++seen[id] == 2) result.push_back(node);
        }
        return result;
    }
};
