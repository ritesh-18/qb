// L1/L2 flatten: Morris-style, O(n) time, O(1) extra space, no recursion: for each node with a left
//   subtree, hang its right subtree on the rightmost node of the left subtree, then move left to right.
// L3 treeToDoublyList: iterative in-order walk linking each node to the previous one, then closing the
//   circle between the last and the first. O(n).
import java.util.*;

class Solution {
    public void flatten(TreeNode root) {
        for (TreeNode cur = root; cur != null; cur = cur.right) {
            if (cur.left != null) {
                TreeNode pre = cur.left;
                while (pre.right != null) pre = pre.right; // visited just before cur.right in preorder
                pre.right = cur.right;
                cur.right = cur.left;
                cur.left = null;
            }
        }
    }

    public TreeNode treeToDoublyList(TreeNode root) {
        if (root == null) return null;
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        TreeNode node = root, first = null, prev = null;
        while (node != null || !stack.isEmpty()) {
            while (node != null) {
                stack.push(node);
                node = node.left;
            }
            TreeNode cur = stack.pop();
            node = cur.right; // read before cur.right is overwritten
            if (prev == null) first = cur;
            else {
                prev.right = cur;
                cur.left = prev;
            }
            prev = cur;
        }
        first.left = prev;
        prev.right = first;
        return first;
    }
}
