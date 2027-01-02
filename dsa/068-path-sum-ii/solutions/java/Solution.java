// L1/L2 pathSum: backtracking DFS with an explicit stack and one shared path; a marker entry pops the
//   node when we leave it. The path is copied only for matching leaves: O(n + output).
// L3 countPathSums: prefix sums along the current root-to-node path in a hash map; a downward path
//   ending here sums to target when an earlier prefix equals (prefix - target). O(n), iterative.
import java.util.*;

class Solution {
    public int[][] pathSum(TreeNode root, int target) {
        List<int[]> result = new ArrayList<>();
        if (root == null) return new int[0][];
        int[] path = new int[16];
        int len = 0;
        long sum = 0;
        ArrayDeque<TreeNode> stack = new ArrayDeque<>(); // LEAVE marks "pop this node off the path"
        stack.push(root);
        while (!stack.isEmpty()) {
            TreeNode item = stack.pop();
            if (item == LEAVE) {
                sum -= path[--len];
                continue;
            }
            if (len == path.length) path = Arrays.copyOf(path, len * 2);
            path[len++] = (int) item.val; // path values fit in an int (the large values only appear in L3)
            sum += item.val;
            stack.push(LEAVE);
            if (item.left == null && item.right == null) {
                if (sum == target) result.add(Arrays.copyOf(path, len));
                continue;
            }
            if (item.right != null) stack.push(item.right); // left is explored first
            if (item.left != null) stack.push(item.left);
        }
        return result.toArray(new int[0][]);
    }

    private static final TreeNode LEAVE = new TreeNode(0);

    public long countPathSums(TreeNode root, int target) {
        if (root == null) return 0;
        Map<Long, Integer> seen = new HashMap<>(); // prefix sums on the current path only
        seen.put(0L, 1);
        long count = 0;
        ArrayDeque<TreeNode> nodes = new ArrayDeque<>();
        ArrayDeque<long[]> info = new ArrayDeque<>(); // {prefix above the node, leaving ? 1 : 0}
        nodes.push(root);
        info.push(new long[] { 0, 0 });
        while (!nodes.isEmpty()) {
            TreeNode node = nodes.pop();
            long[] e = info.pop();
            long here = e[0] + node.val;
            if (e[1] == 1) { // leaving: this prefix is no longer on the path
                if (seen.merge(here, -1, Integer::sum) == 0) seen.remove(here);
                continue;
            }
            count += seen.getOrDefault(here - target, 0);
            seen.merge(here, 1, Integer::sum);
            nodes.push(node);
            info.push(new long[] { e[0], 1 });
            if (node.right != null) { nodes.push(node.right); info.push(new long[] { here, 0 }); }
            if (node.left != null) { nodes.push(node.left); info.push(new long[] { here, 0 }); }
        }
        return count;
    }
}
