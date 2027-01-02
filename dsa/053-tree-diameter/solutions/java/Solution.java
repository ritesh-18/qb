// L1/L2 diameterOfBinaryTree: compute heights bottom-up (children-first order, no recursion); the
//   longest path bends at some node with left height + right height edges. O(n).
// L3 diameterPath: find the best bend node, then follow each side's taller child down. O(n).
import java.util.*;

class Solution {
    /** Every node, children before parents (reversed pre-order), iteratively. */
    private static List<TreeNode> childrenFirst(TreeNode root) {
        List<TreeNode> order = new ArrayList<>();
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        if (root != null) stack.push(root);
        while (!stack.isEmpty()) {
            TreeNode node = stack.pop();
            order.add(node);
            if (node.left != null) stack.push(node.left);
            if (node.right != null) stack.push(node.right);
        }
        Collections.reverse(order);
        return order;
    }

    /** Nodes on the longest downward path from each node. */
    private static Map<TreeNode, Integer> heights(List<TreeNode> order) {
        Map<TreeNode, Integer> h = new IdentityHashMap<>();
        for (TreeNode node : order) h.put(node, 1 + Math.max(height(h, node.left), height(h, node.right)));
        return h;
    }

    private static int height(Map<TreeNode, Integer> h, TreeNode node) {
        return node == null ? 0 : h.get(node);
    }

    public int diameterOfBinaryTree(TreeNode root) {
        List<TreeNode> order = childrenFirst(root);
        Map<TreeNode, Integer> h = heights(order);
        int best = 0;
        for (TreeNode node : order) best = Math.max(best, height(h, node.left) + height(h, node.right));
        return best;
    }

    public int[] diameterPath(TreeNode root) {
        if (root == null) return new int[0];
        List<TreeNode> order = childrenFirst(root);
        Map<TreeNode, Integer> h = heights(order);
        TreeNode bend = root;
        int best = -1;
        for (TreeNode node : order) {
            int len = height(h, node.left) + height(h, node.right);
            if (len > best) {
                best = len;
                bend = node;
            }
        }
        List<Integer> left = walkDown(h, bend.left), right = walkDown(h, bend.right);
        int[] out = new int[left.size() + 1 + right.size()];
        int i = 0;
        for (int k = left.size() - 1; k >= 0; k--) out[i++] = left.get(k);
        out[i++] = bend.val;
        for (int v : right) out[i++] = v;
        return out;
    }

    /** Values along the tallest downward path (the left child wins ties). */
    private static List<Integer> walkDown(Map<TreeNode, Integer> h, TreeNode start) {
        List<Integer> vals = new ArrayList<>();
        for (TreeNode cur = start; cur != null; cur = height(h, cur.left) >= height(h, cur.right) ? cur.left : cur.right)
            vals.add(cur.val);
        return vals;
    }
}
