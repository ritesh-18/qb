// L1/L2 isBalanced: heights bottom-up in children-first order (no recursion), stopping at the first
//   node out of balance. O(n).
// L3 balanceBST: iterative in-order gives the sorted values; build from the middle out for minimal
//   height (recursion depth only log n). O(n).
import java.util.*;

class Solution {
    public boolean isBalanced(TreeNode root) {
        List<TreeNode> order = new ArrayList<>(); // pre-order; reversed, children come before parents
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        if (root != null) stack.push(root);
        while (!stack.isEmpty()) {
            TreeNode node = stack.pop();
            order.add(node);
            if (node.left != null) stack.push(node.left);
            if (node.right != null) stack.push(node.right);
        }
        Map<TreeNode, Integer> height = new IdentityHashMap<>();
        for (int i = order.size() - 1; i >= 0; i--) {
            TreeNode node = order.get(i);
            int l = node.left == null ? 0 : height.get(node.left);
            int r = node.right == null ? 0 : height.get(node.right);
            if (Math.abs(l - r) > 1) return false;
            height.put(node, 1 + Math.max(l, r));
        }
        return true;
    }

    public TreeNode balanceBST(TreeNode root) {
        List<Integer> sorted = new ArrayList<>();
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        TreeNode cur = root;
        while (cur != null || !stack.isEmpty()) {
            while (cur != null) {
                stack.push(cur);
                cur = cur.left;
            }
            TreeNode node = stack.pop();
            sorted.add(node.val);
            cur = node.right;
        }
        return build(sorted, 0, sorted.size() - 1);
    }

    private static TreeNode build(List<Integer> sorted, int lo, int hi) {
        if (lo > hi) return null;
        int mid = (lo + hi) >>> 1;
        return new TreeNode(sorted.get(mid), build(sorted, lo, mid - 1), build(sorted, mid + 1, hi));
    }
}
