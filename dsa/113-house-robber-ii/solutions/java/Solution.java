// L1, L2: the first and last houses can't both be robbed, so take the better of the linear
//         robber on houses [0, n-2] and on [1, n-1]: O(n) time, O(1) space.
// L3: tree DP, iterative: visit nodes in pre-order, then process them in reverse (children first),
//     keeping (best with node robbed, best without it). O(n), safe on very deep trees.
import java.util.*;

class Solution {
    private static long robRange(int[] nums, int from, int to) {
        long skip = 0, take = 0;
        for (int i = from; i <= to; i++) {
            long next = Math.max(take, skip + nums[i]);
            skip = take;
            take = next;
        }
        return take;
    }

    public int robCircle(int[] nums) {
        for (int x : nums) {
            if (x < 0) throw new IllegalArgumentException("amounts must be non-negative numbers");
        }
        int n = nums.length;
        if (n == 0) return 0;
        if (n == 1) return nums[0];
        return (int) Math.max(robRange(nums, 0, n - 2), robRange(nums, 1, n - 1));
    }

    public int robTree(TreeNode root) {
        if (root == null) return 0;
        List<TreeNode> order = new ArrayList<>();
        Deque<TreeNode> stack = new ArrayDeque<>();
        stack.push(root);
        while (!stack.isEmpty()) {
            TreeNode node = stack.pop();
            if (node.val < 0) throw new IllegalArgumentException("amounts must be non-negative numbers");
            order.add(node);
            if (node.left != null) stack.push(node.left);
            if (node.right != null) stack.push(node.right);
        }
        Map<TreeNode, long[]> best = new IdentityHashMap<>(); // node -> {with node, without node}
        long[] none = {0, 0};
        for (int i = order.size() - 1; i >= 0; i--) {
            TreeNode node = order.get(i);
            long[] l = node.left == null ? none : best.get(node.left);
            long[] r = node.right == null ? none : best.get(node.right);
            best.put(node, new long[] {node.val + l[1] + r[1], Math.max(l[0], l[1]) + Math.max(r[0], r[1])});
        }
        long[] top = best.get(root);
        return (int) Math.max(top[0], top[1]);
    }
}
