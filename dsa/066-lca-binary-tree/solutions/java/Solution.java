// L1 lowestCommonAncestor: record parents with an iterative DFS until p and q are found, collect p's
//   ancestors, then walk up from q to the first shared one. O(n), no recursion.
// L2 LCAIndex: binary lifting. BFS assigns ids (parents first) and depths; up[j][i] is the 2^j-th
//   ancestor. Build O(n log n), query O(log n).
// L3 lcaOfNodes: count targets per subtree bottom-up; the first node whose count reaches the number of
//   distinct targets is the lowest common ancestor. O(n).
import java.util.*;

class Solution {
    public TreeNode lowestCommonAncestor(TreeNode root, TreeNode p, TreeNode q) {
        Map<TreeNode, TreeNode> parent = new IdentityHashMap<>();
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        if (root != null) {
            parent.put(root, null);
            stack.push(root);
        }
        while (!stack.isEmpty() && !(parent.containsKey(p) && parent.containsKey(q))) {
            TreeNode n = stack.pop();
            for (TreeNode c : new TreeNode[] { n.left, n.right }) {
                if (c != null) {
                    parent.put(c, n);
                    stack.push(c);
                }
            }
        }
        if (!parent.containsKey(p) || !parent.containsKey(q))
            throw new IllegalArgumentException("p and q must both be in the tree");
        Set<TreeNode> ancestors = Collections.newSetFromMap(new IdentityHashMap<>());
        for (TreeNode cur = p; cur != null; cur = parent.get(cur)) ancestors.add(cur);
        for (TreeNode cur = q; ; cur = parent.get(cur)) if (ancestors.contains(cur)) return cur; // root is shared
    }

    public TreeNode lcaOfNodes(TreeNode root, TreeNode[] nodes) {
        Set<TreeNode> targets = Collections.newSetFromMap(new IdentityHashMap<>());
        targets.addAll(Arrays.asList(nodes));
        if (root == null || targets.isEmpty()) return null;
        List<TreeNode> order = new ArrayList<>(); // pre-order; reversed, children come first
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        stack.push(root);
        while (!stack.isEmpty()) {
            TreeNode n = stack.pop();
            order.add(n);
            if (n.left != null) stack.push(n.left);
            if (n.right != null) stack.push(n.right);
        }
        Map<TreeNode, Integer> count = new IdentityHashMap<>();
        for (int i = order.size() - 1; i >= 0; i--) {
            TreeNode n = order.get(i);
            int c = (targets.contains(n) ? 1 : 0)
                    + (n.left != null ? count.get(n.left) : 0)
                    + (n.right != null ? count.get(n.right) : 0);
            if (c == targets.size()) return n; // children come before parents, so this is the lowest
            count.put(n, c);
        }
        return null; // some target is not in the tree
    }
}

class LCAIndex {
    private final Map<TreeNode, Integer> id = new IdentityHashMap<>();
    private final List<TreeNode> nodes = new ArrayList<>();
    private final int[] depth;
    private final int[][] up; // up[j][i] = 2^j-th ancestor of node i, or -1

    public LCAIndex(TreeNode root) {
        List<Integer> parent = new ArrayList<>(), depths = new ArrayList<>();
        if (root != null) {
            add(root, -1, 0, parent, depths);
            for (int h = 0; h < nodes.size(); h++) { // BFS: parents get ids before children
                TreeNode n = nodes.get(h);
                for (TreeNode c : new TreeNode[] { n.left, n.right })
                    if (c != null) add(c, h, depths.get(h) + 1, parent, depths);
            }
        }
        int size = nodes.size(), levels = 1;
        while ((1 << levels) < size) levels++;
        depth = depths.stream().mapToInt(Integer::intValue).toArray();
        up = new int[levels][];
        up[0] = parent.stream().mapToInt(Integer::intValue).toArray();
        for (int j = 1; j < levels; j++) {
            up[j] = new int[size];
            for (int i = 0; i < size; i++) {
                int mid = up[j - 1][i];
                up[j][i] = mid == -1 ? -1 : up[j - 1][mid];
            }
        }
    }

    private void add(TreeNode node, int parentId, int d, List<Integer> parent, List<Integer> depths) {
        id.put(node, nodes.size());
        nodes.add(node);
        depths.add(d);
        parent.add(parentId);
    }

    public TreeNode query(TreeNode p, TreeNode q) {
        Integer pa = id.get(p), qb = id.get(q);
        if (pa == null || qb == null) return null;
        int a = pa, b = qb;
        if (depth[a] < depth[b]) { int t = a; a = b; b = t; }
        for (int j = 0, diff = depth[a] - depth[b]; diff > 0; j++, diff >>= 1) // lift a to b's depth
            if ((diff & 1) != 0) a = up[j][a];
        if (a == b) return nodes.get(a);
        for (int j = up.length - 1; j >= 0; j--) { // lift both while their ancestors differ
            if (up[j][a] != up[j][b]) {
                a = up[j][a];
                b = up[j][b];
            }
        }
        return nodes.get(up[0][a]);
    }
}
