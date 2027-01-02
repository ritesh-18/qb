// L1/L2 kthSmallest: iterative in-order walk that stops at the k-th visit. O(h + k) time, O(h) space.
// (L3 OrderStatisticTree's constructor takes a lazy iterator and is TypeScript-only for now.)
import java.util.*;

class Solution {
    public long kthSmallest(TreeNode root, int k) {
        if (k < 1) throw new IllegalArgumentException("k must be a positive integer, got " + k);
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        TreeNode node = root;
        int remaining = k;
        while (node != null || !stack.isEmpty()) {
            while (node != null) {
                stack.push(node);
                node = node.left;
            }
            TreeNode top = stack.pop();
            if (--remaining == 0) return top.val;
            node = top.right;
        }
        throw new IllegalArgumentException("k = " + k + " is larger than the number of nodes");
    }
}
