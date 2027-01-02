// L1/L2 maxPathSum: one bottom-up pass (children first, no recursion).
//   gain(n)    = n.val + max(0, gain(left), gain(right))            a path the parent can extend
//   through(n) = n.val + max(0, gain(left)) + max(0, gain(right))   a path that bends at n
//   The answer is the best `through`. O(n).
// L3 maxPathNodes: the same pass, remembering which child each gain continues into, then walk down
//   both sides of the best bend node. O(n).
import java.util.*;

class Solution {
    private static final class Analysis {
        long bestSum = Long.MIN_VALUE;
        TreeNode top;
        final Map<TreeNode, Long> gain = new IdentityHashMap<>();
        final Map<TreeNode, TreeNode> next = new IdentityHashMap<>(); // child the downward path uses
    }

    private static Analysis analyse(TreeNode root) {
        if (root == null) throw new IllegalArgumentException("the tree is empty");
        List<TreeNode> order = new ArrayList<>();
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        stack.push(root);
        while (!stack.isEmpty()) {
            TreeNode n = stack.pop();
            order.add(n);
            if (n.left != null) stack.push(n.left);
            if (n.right != null) stack.push(n.right);
        }
        Analysis a = new Analysis();
        a.top = root;
        for (int i = order.size() - 1; i >= 0; i--) { // children before parents
            TreeNode n = order.get(i);
            long gl = n.left != null ? Math.max(0, a.gain.get(n.left)) : 0;
            long gr = n.right != null ? Math.max(0, a.gain.get(n.right)) : 0;
            long through = n.val + gl + gr;
            if (through > a.bestSum) {
                a.bestSum = through;
                a.top = n;
            }
            if (gl >= gr && gl > 0) {
                a.gain.put(n, n.val + gl);
                a.next.put(n, n.left);
            } else if (gr > 0) {
                a.gain.put(n, n.val + gr);
                a.next.put(n, n.right);
            } else {
                a.gain.put(n, (long) n.val);
                a.next.put(n, null);
            }
        }
        return a;
    }

    public long maxPathSum(TreeNode root) {
        return analyse(root).bestSum;
    }

    public TreeNode[] maxPathNodes(TreeNode root) {
        Analysis a = analyse(root);
        List<TreeNode> left = down(a, a.top.left), right = down(a, a.top.right);
        List<TreeNode> out = new ArrayList<>();
        for (int i = left.size() - 1; i >= 0; i--) out.add(left.get(i));
        out.add(a.top);
        out.addAll(right);
        return out.toArray(new TreeNode[0]);
    }

    /** The downward path from start, or nothing if it doesn't add to the sum. */
    private static List<TreeNode> down(Analysis a, TreeNode start) {
        List<TreeNode> out = new ArrayList<>();
        if (start == null || a.gain.get(start) <= 0) return out;
        for (TreeNode n = start; n != null; n = a.next.get(n)) out.add(n);
        return out;
    }
}
