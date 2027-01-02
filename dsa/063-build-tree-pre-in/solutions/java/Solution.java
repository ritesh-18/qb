// L1/L2 buildTree: iterative O(n). The stack holds the path of nodes still waiting for a right
//   child. While the top isn't the next inorder value, the next preorder value is its left child;
//   otherwise pop the finished nodes and attach it as the right child of the last one popped.
// L3 buildTreeFromPostIn: the mirror image: read both traversals backwards, swapping left and right.
import java.util.*;

class Solution {
    private static void checkLengths(int[] a, int[] b) {
        if (a.length != b.length)
            throw new IllegalArgumentException("traversals have different lengths: " + a.length + " and " + b.length);
    }

    public TreeNode buildTree(int[] preorder, int[] inorder) {
        checkLengths(preorder, inorder);
        if (preorder.length == 0) return null;
        TreeNode root = new TreeNode(preorder[0]);
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        stack.push(root);
        int inIdx = 0;
        for (int i = 1; i < preorder.length; i++) {
            TreeNode child = new TreeNode(preorder[i]);
            TreeNode parent = stack.peek();
            if (parent.val != inorder[inIdx]) {
                parent.left = child;
            } else {
                while (!stack.isEmpty() && stack.peek().val == inorder[inIdx]) {
                    parent = stack.pop();
                    inIdx++;
                }
                parent.right = child;
            }
            stack.push(child);
        }
        return root;
    }

    public TreeNode buildTreeFromPostIn(int[] postorder, int[] inorder) {
        checkLengths(postorder, inorder);
        int n = postorder.length;
        if (n == 0) return null;
        TreeNode root = new TreeNode(postorder[n - 1]);
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        stack.push(root);
        int inIdx = n - 1;
        for (int i = n - 2; i >= 0; i--) {
            TreeNode child = new TreeNode(postorder[i]);
            TreeNode parent = stack.peek();
            if (parent.val != inorder[inIdx]) {
                parent.right = child;
            } else {
                while (!stack.isEmpty() && stack.peek().val == inorder[inIdx]) {
                    parent = stack.pop();
                    inIdx--;
                }
                parent.left = child;
            }
            stack.push(child);
        }
        return root;
    }
}
