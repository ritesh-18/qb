// L1/L2 zigzagLevelOrder: BFS level by level, always enqueueing children left to right, and writing
//   each level's values from the front or the back by index. O(n).
// L3 zigzagNary: the same BFS over an N-ary node's children list. O(n).
import java.util.*;

class Solution {
    public int[][] zigzagLevelOrder(TreeNode root) {
        List<int[]> result = new ArrayList<>();
        ArrayDeque<TreeNode> queue = new ArrayDeque<>();
        if (root != null) queue.add(root);
        boolean leftToRight = true;
        while (!queue.isEmpty()) {
            int width = queue.size();
            int[] values = new int[width];
            for (int i = 0; i < width; i++) {
                TreeNode node = queue.poll();
                values[leftToRight ? i : width - 1 - i] = node.val;
                if (node.left != null) queue.add(node.left);
                if (node.right != null) queue.add(node.right);
            }
            result.add(values);
            leftToRight = !leftToRight;
        }
        return result.toArray(new int[0][]);
    }

    public int[][] zigzagNary(NaryNode root) {
        List<int[]> result = new ArrayList<>();
        ArrayDeque<NaryNode> queue = new ArrayDeque<>();
        if (root != null) queue.add(root);
        boolean leftToRight = true;
        while (!queue.isEmpty()) {
            int width = queue.size();
            int[] values = new int[width];
            for (int i = 0; i < width; i++) {
                NaryNode node = queue.poll();
                values[leftToRight ? i : width - 1 - i] = node.val;
                for (NaryNode c : node.children) if (c != null) queue.add(c);
            }
            result.add(values);
            leftToRight = !leftToRight;
        }
        return result.toArray(new int[0][]);
    }
}
