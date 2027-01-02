// 113 · House Robber II
// L1/L2 robCircle: the first and last houses can't both be robbed, so take the better of
//    the straight-line answer without the last house and without the first. O(n), O(1) space.
// L3 robTree: for each node, the best total with and without it, computed bottom-up over an
//    iterative pre-order (reversed), so deep trees need no recursion. O(n).

class Solution {
    static long long robRange(const vector<int>& nums, int from, int to) {
        long long skip = 0, take = 0;
        for (int i = from; i <= to; i++) {
            long long next = max(take, skip + nums[i]);
            skip = take;
            take = next;
        }
        return take;
    }

public:
    int robCircle(vector<int>& nums) {
        for (int x : nums)
            if (x < 0) throw invalid_argument("amounts must be non-negative numbers");
        int n = nums.size();
        if (n == 0) return 0;
        if (n == 1) return nums[0];
        return max(robRange(nums, 0, n - 2), robRange(nums, 1, n - 1));
    }

    int robTree(TreeNode* root) {
        if (!root) return 0;
        vector<TreeNode*> order, stack = {root};
        while (!stack.empty()) {
            TreeNode* node = stack.back();
            stack.pop_back();
            if (node->val < 0) throw invalid_argument("amounts must be non-negative numbers");
            order.push_back(node);
            if (node->left) stack.push_back(node->left);
            if (node->right) stack.push_back(node->right);
        }
        // Children appear after their parent in `order`, so a reverse pass sees them first.
        unordered_map<TreeNode*, pair<long long, long long>> best;  // (with node, without node)
        best.reserve(order.size());
        for (auto it = order.rbegin(); it != order.rend(); ++it) {
            TreeNode* node = *it;
            auto get = [&](TreeNode* c) { return c ? best[c] : pair<long long, long long>{0, 0}; };
            auto [lw, lo] = get(node->left);
            auto [rw, ro] = get(node->right);
            best[node] = {node->val + lo + ro, max(lw, lo) + max(rw, ro)};
        }
        return max(best[root].first, best[root].second);
    }
};
