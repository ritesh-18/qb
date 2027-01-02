// L1/L2 rightSideView: BFS by levels; the last node of each level is visible from the right. O(n).
// L3 verticalOrder: BFS carrying a column number (left -1, right +1); BFS already visits top to
//   bottom and left to right, so appending in visit order is enough. O(n).
import java.util.*;

class Solution {
    public int[] rightSideView(TreeNode root) {
        List<Integer> view = new ArrayList<>();
        ArrayDeque<TreeNode> queue = new ArrayDeque<>();
        if (root != null) queue.add(root);
        while (!queue.isEmpty()) {
            for (int i = queue.size(); i > 0; i--) {
                TreeNode node = queue.poll();
                if (i == 1) view.add(node.val); // last of its level
                if (node.left != null) queue.add(node.left);
                if (node.right != null) queue.add(node.right);
            }
        }
        return view.stream().mapToInt(Integer::intValue).toArray();
    }

    public int[][] verticalOrder(TreeNode root) {
        if (root == null) return new int[0][];
        Map<Integer, List<Integer>> columns = new HashMap<>();
        int minCol = 0, maxCol = 0;
        ArrayDeque<TreeNode> nodes = new ArrayDeque<>();
        ArrayDeque<Integer> cols = new ArrayDeque<>();
        nodes.add(root);
        cols.add(0);
        while (!nodes.isEmpty()) {
            TreeNode node = nodes.poll();
            int col = cols.poll();
            columns.computeIfAbsent(col, c -> new ArrayList<>()).add(node.val);
            minCol = Math.min(minCol, col);
            maxCol = Math.max(maxCol, col);
            if (node.left != null) { nodes.add(node.left); cols.add(col - 1); }
            if (node.right != null) { nodes.add(node.right); cols.add(col + 1); }
        }
        int[][] result = new int[maxCol - minCol + 1][]; // columns are contiguous
        for (int c = minCol; c <= maxCol; c++)
            result[c - minCol] = columns.get(c).stream().mapToInt(Integer::intValue).toArray();
        return result;
    }
}
