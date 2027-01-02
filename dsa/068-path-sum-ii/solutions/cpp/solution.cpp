// Path Sum II.
// L1/L2 pathSum: iterative DFS with "leave" markers maintaining the current path and its sum; copy the
//    path at each matching leaf. O(n + output), no recursion.
// L3 countPathSums: prefix sums along the root path in a hash map (added on enter, removed on leave);
//    paths ending here = count of (prefix - target). O(n).

class Solution {
public:
    vector<vector<int>> pathSum(TreeNode* root, int target) {
        vector<vector<int>> result;
        if (!root) return result;
        vector<int> path;
        long long sum = 0;
        vector<TreeNode*> stack{root};  // nullptr means "leave the last node on the path"
        while (!stack.empty()) {
            TreeNode* item = stack.back();
            stack.pop_back();
            if (!item) {
                sum -= path.back();
                path.pop_back();
                continue;
            }
            path.push_back(item->val);
            sum += item->val;
            stack.push_back(nullptr);
            if (!item->left && !item->right) {
                if (sum == target) result.push_back(path);
                continue;
            }
            if (item->right) stack.push_back(item->right);
            if (item->left) stack.push_back(item->left);
        }
        return result;
    }

    long long countPathSums(TreeNode* root, int target) {
        if (!root) return 0;
        unordered_map<long long, int> seen{{0, 1}};
        long long count = 0;
        struct Frame {
            TreeNode* node;
            long long prefix;
            bool leaving;
        };
        vector<Frame> stack{{root, 0, false}};
        while (!stack.empty()) {
            auto [node, prefix, leaving] = stack.back();
            stack.pop_back();
            long long here = prefix + node->val;
            if (leaving) {
                if (--seen[here] == 0) seen.erase(here);
                continue;
            }
            auto it = seen.find(here - target);
            if (it != seen.end()) count += it->second;
            seen[here]++;
            stack.push_back({node, prefix, true});
            if (node->right) stack.push_back({node->right, here, false});
            if (node->left) stack.push_back({node->left, here, false});
        }
        return count;
    }
};
