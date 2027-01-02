// Serialize and Deserialize Binary Tree.
// L1/L2 serialize / deserialize: level order with '#' for missing children (trailing '#'s trimmed),
//    joined by ','. Rebuild with a queue, handing out two tokens per node. O(n), no recursion.
// L3 serializeBST / deserializeBST: preorder values only; rebuild in O(n) with a stack of nodes whose
//    right side is still open (a value smaller than the top is its left child; otherwise pop to the last
//    smaller node and attach on its right).

namespace {

vector<string> split(const string& s, char sep) {
    vector<string> out;
    size_t start = 0;
    for (size_t i = 0; i <= s.size(); i++)
        if (i == s.size() || s[i] == sep) {
            out.push_back(s.substr(start, i - start));
            start = i + 1;
        }
    return out;
}

}  // namespace

class Solution {
public:
    string serialize(TreeNode* root) {
        vector<string> out;
        vector<TreeNode*> queue{root};
        for (size_t h = 0; h < queue.size(); h++) {
            TreeNode* node = queue[h];
            if (!node) {
                out.push_back("#");
                continue;
            }
            out.push_back(to_string(node->val));
            queue.push_back(node->left);
            queue.push_back(node->right);
        }
        while (!out.empty() && out.back() == "#") out.pop_back();
        string data;
        for (size_t i = 0; i < out.size(); i++) {
            if (i) data += ',';
            data += out[i];
        }
        return data;
    }

    TreeNode* deserialize(string& data) {
        if (data.empty()) return nullptr;
        vector<string> tokens = split(data, ',');
        size_t i = 0;
        auto make = [&]() -> TreeNode* {
            if (i >= tokens.size()) return nullptr;
            const string& t = tokens[i++];
            return t == "#" ? nullptr : new TreeNode(stoll(t));
        };
        TreeNode* root = make();
        if (!root) return nullptr;
        vector<TreeNode*> queue{root};
        for (size_t head = 0; i < tokens.size() && head < queue.size(); head++) {
            TreeNode* node = queue[head];
            if ((node->left = make())) queue.push_back(node->left);
            if ((node->right = make())) queue.push_back(node->right);
        }
        return root;
    }

    string serializeBST(TreeNode* root) {
        string out;
        vector<TreeNode*> stack;
        if (root) stack.push_back(root);
        while (!stack.empty()) {
            TreeNode* n = stack.back();
            stack.pop_back();
            if (!out.empty()) out += ',';
            out += to_string(n->val);
            if (n->right) stack.push_back(n->right);
            if (n->left) stack.push_back(n->left);
        }
        return out;
    }

    TreeNode* deserializeBST(string& data) {
        if (data.empty()) return nullptr;
        vector<string> vals = split(data, ',');
        TreeNode* root = new TreeNode(stoll(vals[0]));
        vector<TreeNode*> stack{root};
        for (size_t i = 1; i < vals.size(); i++) {
            TreeNode* node = new TreeNode(stoll(vals[i]));
            TreeNode* parent = stack.back();
            if (node->val < parent->val) {
                parent->left = node;
            } else {
                while (!stack.empty() && stack.back()->val < node->val) {
                    parent = stack.back();
                    stack.pop_back();
                }
                parent->right = node;
            }
            stack.push_back(node);
        }
        return root;
    }
};
