// L1/L2 isSameTree: walk both trees in lock-step with a stack of pairs. O(n), iterative.
// L3 flipEquiv: values are unique, so a matched pair's children can line up only one way: pair a's
//   left child with whichever of b's children has the same value. O(n).
import java.util.*;

class Solution {
    public boolean isSameTree(TreeNode p, TreeNode q) {
        ArrayDeque<TreeNode[]> stack = new ArrayDeque<>();
        stack.push(new TreeNode[] { p, q });
        while (!stack.isEmpty()) {
            TreeNode[] pair = stack.pop();
            TreeNode a = pair[0], b = pair[1];
            if (a == null && b == null) continue;
            if (a == null || b == null || a.val != b.val) return false;
            stack.push(new TreeNode[] { a.left, b.left });
            stack.push(new TreeNode[] { a.right, b.right });
        }
        return true;
    }

    private static Integer valOf(TreeNode n) {
        return n == null ? null : n.val;
    }

    public boolean flipEquiv(TreeNode p, TreeNode q) {
        ArrayDeque<TreeNode[]> stack = new ArrayDeque<>();
        stack.push(new TreeNode[] { p, q });
        while (!stack.isEmpty()) {
            TreeNode[] pair = stack.pop();
            TreeNode a = pair[0], b = pair[1];
            if (a == null && b == null) continue;
            if (a == null || b == null || a.val != b.val) return false;
            if (Objects.equals(valOf(a.left), valOf(b.left))) {
                stack.push(new TreeNode[] { a.left, b.left });
                stack.push(new TreeNode[] { a.right, b.right });
            } else {
                stack.push(new TreeNode[] { a.left, b.right });
                stack.push(new TreeNode[] { a.right, b.left });
            }
        }
        return true;
    }
}
