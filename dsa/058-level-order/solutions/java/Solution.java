// L1/L2 levelOrder: BFS one whole level at a time. O(n).
// L3 zigzagLevelOrder: the same BFS, reversing every other level's values. O(n).
import java.util.*;

class Solution {
    public long[][] levelOrder(TreeNode root) {
        List<long[]> result = new ArrayList<>();
        ArrayDeque<TreeNode> queue = new ArrayDeque<>();
        if (root != null) queue.add(root);
        while (!queue.isEmpty()) {
            long[] values = new long[queue.size()];
            for (int i = 0; i < values.length; i++) {
                TreeNode node = queue.poll();
                values[i] = node.val;
                if (node.left != null) queue.add(node.left);
                if (node.right != null) queue.add(node.right);
            }
            result.add(values);
        }
        return result.toArray(new long[0][]);
    }

    public int[][] zigzagLevelOrder(TreeNode root) {
        long[][] levels = levelOrder(root);
        int[][] out = new int[levels.length][];
        for (int d = 0; d < levels.length; d++) {
            int n = levels[d].length;
            out[d] = new int[n];
            for (int i = 0; i < n; i++) out[d][i] = (int) levels[d][d % 2 == 0 ? i : n - 1 - i];
        }
        return out;
    }
}
