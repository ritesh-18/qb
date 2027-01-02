// L1/L2 isValidBST: iterative in-order walk; a BST's in-order values are strictly increasing. O(n).
// L3 largestBSTSubtree: post-order (children first, no recursion); each subtree reports whether it
//   is a BST, its size and its value range, so the parent decides in O(1). O(n).
import java.util.*;

class Solution {
    public boolean isValidBST(TreeNode root) {
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        TreeNode node = root;
        boolean hasPrev = false;
        long prev = 0;
        while (node != null || !stack.isEmpty()) {
            while (node != null) {
                stack.push(node);
                node = node.left;
            }
            TreeNode top = stack.pop();
            if (hasPrev && top.val <= prev) return false;
            hasPrev = true;
            prev = top.val;
            node = top.right;
        }
        return true;
    }

    /** Summary of a subtree; size < 0 means "not a BST". */
    private record Info(int size, long min, long max) {
        static final Info EMPTY = new Info(0, Long.MAX_VALUE, Long.MIN_VALUE);
        static final Info NOT_BST = new Info(-1, 0, 0);
    }

    public int largestBSTSubtree(TreeNode root) {
        List<TreeNode> order = new ArrayList<>(); // pre-order; reversed, children come first
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        if (root != null) stack.push(root);
        while (!stack.isEmpty()) {
            TreeNode n = stack.pop();
            order.add(n);
            if (n.left != null) stack.push(n.left);
            if (n.right != null) stack.push(n.right);
        }
        Map<TreeNode, Info> info = new IdentityHashMap<>();
        int best = 0;
        for (int i = order.size() - 1; i >= 0; i--) {
            TreeNode n = order.get(i);
            Info l = n.left == null ? Info.EMPTY : info.get(n.left);
            Info r = n.right == null ? Info.EMPTY : info.get(n.right);
            if (l.size() >= 0 && r.size() >= 0 && l.max() < n.val && n.val < r.min()) {
                int size = l.size() + r.size() + 1;
                best = Math.max(best, size);
                info.put(n, new Info(size, Math.min(l.min(), n.val), Math.max(r.max(), n.val)));
            } else {
                info.put(n, Info.NOT_BST);
            }
        }
        return best;
    }
}
