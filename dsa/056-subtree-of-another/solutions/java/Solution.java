// L1/L2 isSubtree: serialise both trees in pre-order with a marker for every missing child (an
//   unambiguous encoding where a subtree is one contiguous slice), then KMP search. O(n + m), iterative.
// L3 findDuplicateSubtrees: give each distinct subtree shape an integer id from (value, left id,
//   right id), bottom-up; report a node the second time its id is seen. O(n).
import java.util.*;

class Solution {
    private static final long NULL = Long.MIN_VALUE; // marks a missing child (values are ints)

    private static long[] serialize(TreeNode root) {
        List<Long> out = new ArrayList<>();
        List<TreeNode> pending = new ArrayList<>(); // ArrayDeque can't hold null, so use a list as the stack
        pending.add(root);
        while (!pending.isEmpty()) {
            TreeNode node = pending.remove(pending.size() - 1);
            if (node == null) {
                out.add(NULL);
                continue;
            }
            out.add((long) node.val);
            pending.add(node.right);
            pending.add(node.left); // left is popped first
        }
        long[] a = new long[out.size()];
        for (int i = 0; i < a.length; i++) a[i] = out.get(i);
        return a;
    }

    /** Knuth-Morris-Pratt: does `pattern` occur as a contiguous slice of `text`? */
    private static boolean contains(long[] text, long[] pattern) {
        if (pattern.length == 0) return true;
        int[] fail = new int[pattern.length];
        for (int i = 1, k = 0; i < pattern.length; i++) {
            while (k > 0 && pattern[i] != pattern[k]) k = fail[k - 1];
            if (pattern[i] == pattern[k]) k++;
            fail[i] = k;
        }
        for (int i = 0, k = 0; i < text.length; i++) {
            while (k > 0 && text[i] != pattern[k]) k = fail[k - 1];
            if (text[i] == pattern[k]) k++;
            if (k == pattern.length) return true;
        }
        return false;
    }

    public boolean isSubtree(TreeNode root, TreeNode sub) {
        if (sub == null) return true; // the empty tree is a subtree of every tree
        if (root == null) return false;
        return contains(serialize(root), serialize(sub));
    }

    public TreeNode[] findDuplicateSubtrees(TreeNode root) {
        List<TreeNode> order = new ArrayList<>(); // pre-order; reversed, children come first
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        if (root != null) stack.push(root);
        while (!stack.isEmpty()) {
            TreeNode node = stack.pop();
            order.add(node);
            if (node.left != null) stack.push(node.left);
            if (node.right != null) stack.push(node.right);
        }
        Map<TreeNode, Integer> idOf = new IdentityHashMap<>();
        Map<List<Integer>, Integer> idByKey = new HashMap<>();
        Map<Integer, Integer> seen = new HashMap<>(); // id -> times seen
        List<TreeNode> result = new ArrayList<>();
        for (int i = order.size() - 1; i >= 0; i--) {
            TreeNode node = order.get(i);
            int l = node.left == null ? 0 : idOf.get(node.left); // 0 means "no child"
            int r = node.right == null ? 0 : idOf.get(node.right);
            int id = idByKey.computeIfAbsent(List.of(node.val, l, r), key -> idByKey.size() + 1);
            idOf.put(node, id);
            if (seen.merge(id, 1, Integer::sum) == 2) result.add(node);
        }
        return result.toArray(new TreeNode[0]);
    }
}
