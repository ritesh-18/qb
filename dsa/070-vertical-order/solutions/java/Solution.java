// L1/L2 verticalOrder: BFS with column numbers; BFS visits each column top to bottom and same-row
//   nodes left to right, so appending in visit order needs no sorting. Columns form a contiguous
//   range. O(n).
// L3 verticalTraversal: the same BFS, then sort each column by (row, value). O(n log n).
import java.util.*;

class Solution {
    /** BFS entries in visit order: {col, row, val}. */
    private static List<int[]> bfs(TreeNode root) {
        List<int[]> out = new ArrayList<>();
        if (root == null) return out;
        ArrayDeque<TreeNode> nodes = new ArrayDeque<>();
        ArrayDeque<int[]> pos = new ArrayDeque<>(); // {col, row}
        nodes.add(root);
        pos.add(new int[] { 0, 0 });
        while (!nodes.isEmpty()) {
            TreeNode n = nodes.poll();
            int[] p = pos.poll();
            out.add(new int[] { p[0], p[1], n.val });
            if (n.left != null) { nodes.add(n.left); pos.add(new int[] { p[0] - 1, p[1] + 1 }); }
            if (n.right != null) { nodes.add(n.right); pos.add(new int[] { p[0] + 1, p[1] + 1 }); }
        }
        return out;
    }

    /** Groups entries by column, in [minCol, maxCol] order, keeping their order inside a column. */
    private static List<List<int[]>> byColumn(List<int[]> entries) {
        int minCol = 0, maxCol = -1;
        for (int[] e : entries) {
            minCol = Math.min(minCol, e[0]);
            maxCol = Math.max(maxCol, e[0]);
        }
        List<List<int[]>> cols = new ArrayList<>();
        for (int c = minCol; c <= maxCol; c++) cols.add(new ArrayList<>());
        for (int[] e : entries) cols.get(e[0] - minCol).add(e);
        return cols;
    }

    public int[][] verticalOrder(TreeNode root) {
        List<List<int[]>> cols = byColumn(bfs(root));
        int[][] result = new int[cols.size()][];
        for (int c = 0; c < cols.size(); c++) result[c] = cols.get(c).stream().mapToInt(e -> e[2]).toArray();
        return result;
    }

    public int[][] verticalTraversal(TreeNode root) {
        List<List<int[]>> cols = byColumn(bfs(root));
        int[][] result = new int[cols.size()][];
        for (int c = 0; c < cols.size(); c++) {
            List<int[]> list = cols.get(c);
            list.sort((a, b) -> a[1] != b[1] ? Integer.compare(a[1], b[1]) : Integer.compare(a[2], b[2]));
            result[c] = list.stream().mapToInt(e -> e[2]).toArray();
        }
        return result;
    }
}
