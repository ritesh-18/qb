// L1/L2 invertTree: visit every node with an explicit stack and swap its children. O(n), iterative.
// L3 invertedCopy: walk the original and build the mirrored copy side by side. O(n).
// L3 isSymmetric: compare the left and right subtrees pairwise (outer with outer, inner with
//   inner) using a stack of pairs. O(n).
import java.util.*;

class Solution {
    public TreeNode invertTree(TreeNode root) {
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        if (root != null) stack.push(root);
        while (!stack.isEmpty()) {
            TreeNode node = stack.pop();
            TreeNode tmp = node.left;
            node.left = node.right;
            node.right = tmp;
            if (node.left != null) stack.push(node.left);
            if (node.right != null) stack.push(node.right);
        }
        return root;
    }

    public TreeNode invertedCopy(TreeNode root) {
        if (root == null) return null;
        TreeNode copyRoot = new TreeNode(root.val);
        ArrayDeque<TreeNode[]> stack = new ArrayDeque<>(); // {original, copy}
        stack.push(new TreeNode[] { root, copyRoot });
        while (!stack.isEmpty()) {
            TreeNode[] pair = stack.pop();
            TreeNode orig = pair[0], copy = pair[1];
            if (orig.right != null) {
                copy.left = new TreeNode(orig.right.val);
                stack.push(new TreeNode[] { orig.right, copy.left });
            }
            if (orig.left != null) {
                copy.right = new TreeNode(orig.left.val);
                stack.push(new TreeNode[] { orig.left, copy.right });
            }
        }
        return copyRoot;
    }

    public boolean isSymmetric(TreeNode root) {
        if (root == null) return true;
        ArrayDeque<TreeNode[]> stack = new ArrayDeque<>();
        stack.push(new TreeNode[] { root.left, root.right });
        while (!stack.isEmpty()) {
            TreeNode[] pair = stack.pop();
            TreeNode a = pair[0], b = pair[1];
            if (a == null && b == null) continue;
            if (a == null || b == null || a.val != b.val) return false;
            stack.push(new TreeNode[] { a.left, b.right });
            stack.push(new TreeNode[] { a.right, b.left });
        }
        return true;
    }
}
