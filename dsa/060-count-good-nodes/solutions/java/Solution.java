// L1/L2 goodNodes: DFS with an explicit stack carrying the largest value on the path above. O(n).
// L3 goodNodesWithK: keep the current root-to-node path's values in a Fenwick tree indexed by value
//   rank; "ancestors greater than v" = path size - (path values <= v). Add on entry, remove on exit.
//   O(n log n), iterative.
import java.util.*;

class Solution {
    public int goodNodes(TreeNode root) {
        if (root == null) return 0;
        int count = 0;
        ArrayDeque<TreeNode> nodes = new ArrayDeque<>();
        ArrayDeque<Long> maxAbove = new ArrayDeque<>();
        nodes.push(root);
        maxAbove.push(root.val);
        while (!nodes.isEmpty()) {
            TreeNode node = nodes.pop();
            long max = maxAbove.pop();
            if (node.val >= max) count++;
            long nextMax = Math.max(max, node.val);
            if (node.left != null) { nodes.push(node.left); maxAbove.push(nextMax); }
            if (node.right != null) { nodes.push(node.right); maxAbove.push(nextMax); }
        }
        return count;
    }

    public int goodNodesWithK(TreeNode root, int k) {
        if (k < 0) throw new IllegalArgumentException("k must be a non-negative integer, got " + k);
        if (root == null) return 0;

        // Rank every distinct value: rank 1 is the smallest.
        List<Long> values = new ArrayList<>();
        ArrayDeque<TreeNode> walk = new ArrayDeque<>();
        walk.push(root);
        while (!walk.isEmpty()) {
            TreeNode node = walk.pop();
            values.add(node.val);
            if (node.left != null) walk.push(node.left);
            if (node.right != null) walk.push(node.right);
        }
        long[] sorted = values.stream().mapToLong(Long::longValue).distinct().sorted().toArray();
        Map<Long, Integer> rank = new HashMap<>();
        for (int i = 0; i < sorted.length; i++) rank.put(sorted[i], i + 1);

        int[] fenwick = new int[sorted.length + 1];
        int pathSize = 0, count = 0;
        // Each node is pushed twice: to enter it, and (exit = true) to leave it after its subtree.
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        ArrayDeque<Boolean> exits = new ArrayDeque<>();
        stack.push(root);
        exits.push(false);
        while (!stack.isEmpty()) {
            TreeNode node = stack.pop();
            boolean exit = exits.pop();
            int r = rank.get(node.val);
            if (exit) {
                add(fenwick, r, -1);
                pathSize--;
                continue;
            }
            if (pathSize - prefix(fenwick, r) <= k) count++; // ancestors strictly greater than node.val
            add(fenwick, r, 1);
            pathSize++;
            stack.push(node); exits.push(true);
            if (node.right != null) { stack.push(node.right); exits.push(false); }
            if (node.left != null) { stack.push(node.left); exits.push(false); }
        }
        return count;
    }

    private static void add(int[] tree, int i, int delta) {
        for (; i < tree.length; i += i & -i) tree[i] += delta;
    }

    private static int prefix(int[] tree, int i) {
        int s = 0;
        for (; i > 0; i -= i & -i) s += tree[i];
        return s;
    }
}
