// L1/L2 lcaBST: walk down from the root while both values are on the same side; the first split
//   point (or a node equal to one of them) is the answer. O(h) time, O(1) space.
// L3 lcaBinaryTree: record parents with one iterative traversal, collect p's ancestors, then walk up
//   from q until one is hit. O(n).
import java.util.*;

class Solution {
    public TreeNode lcaBST(TreeNode root, long p, int q) {
        long lo = Math.min(p, q), hi = Math.max(p, q);
        TreeNode cur = root;
        while (cur != null) {
            if (hi < cur.val) cur = cur.left;
            else if (lo > cur.val) cur = cur.right;
            else return cur; // lo <= cur.val <= hi
        }
        return null;
    }

    public TreeNode lcaBinaryTree(TreeNode root, int p, int q) {
        if (root == null) return null;
        Map<TreeNode, TreeNode> parent = new IdentityHashMap<>();
        parent.put(root, null);
        TreeNode pNode = null, qNode = null;
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        stack.push(root);
        while (!stack.isEmpty() && (pNode == null || qNode == null)) {
            TreeNode node = stack.pop();
            if (node.val == p) pNode = node;
            if (node.val == q) qNode = node;
            for (TreeNode child : new TreeNode[] { node.left, node.right }) {
                if (child != null) {
                    parent.put(child, node);
                    stack.push(child);
                }
            }
        }
        if (pNode == null || qNode == null) return null;
        Set<TreeNode> ancestors = Collections.newSetFromMap(new IdentityHashMap<>());
        for (TreeNode cur = pNode; cur != null; cur = parent.get(cur)) ancestors.add(cur);
        for (TreeNode cur = qNode; cur != null; cur = parent.get(cur)) if (ancestors.contains(cur)) return cur;
        return null; // unreachable: the root is an ancestor of both
    }
}
