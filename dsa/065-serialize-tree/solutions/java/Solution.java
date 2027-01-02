// L1/L2 serialize/deserialize: level order with "#" for missing children (trailing "#" trimmed),
//   iterative both ways, so depth doesn't matter. O(n).
// L3 serializeBST/deserializeBST: preorder alone is enough for a BST. Rebuild in O(n) with a stack of
//   nodes that may still get a right child: a smaller value is the top's left child; a larger one is
//   the right child of the last ancestor popped that is smaller than it.
import java.util.*;

class Solution {
    private static final String NULL = "#";

    public String serialize(TreeNode root) {
        List<String> out = new ArrayList<>();
        List<TreeNode> queue = new ArrayList<>(); // may hold nulls
        queue.add(root);
        for (int h = 0; h < queue.size(); h++) {
            TreeNode node = queue.get(h);
            if (node == null) {
                out.add(NULL);
                continue;
            }
            out.add(String.valueOf(node.val));
            queue.add(node.left);
            queue.add(node.right);
        }
        while (!out.isEmpty() && out.get(out.size() - 1).equals(NULL)) out.remove(out.size() - 1);
        return String.join(",", out);
    }

    public TreeNode deserialize(String data) {
        if (data.isEmpty()) return null;
        String[] tokens = data.split(",", -1);
        TreeNode root = make(tokens[0]);
        if (root == null) return null;
        ArrayDeque<TreeNode> queue = new ArrayDeque<>();
        queue.add(root);
        int i = 1;
        while (i < tokens.length && !queue.isEmpty()) {
            TreeNode node = queue.poll();
            node.left = make(tokens[i++]);
            if (node.left != null) queue.add(node.left);
            node.right = i < tokens.length ? make(tokens[i++]) : null;
            if (node.right != null) queue.add(node.right);
        }
        return root;
    }

    private static TreeNode make(String t) {
        return t.equals(NULL) ? null : new TreeNode(Long.parseLong(t));
    }

    public String serializeBST(TreeNode root) {
        StringJoiner out = new StringJoiner(",");
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        if (root != null) stack.push(root);
        while (!stack.isEmpty()) {
            TreeNode n = stack.pop();
            out.add(String.valueOf(n.val));
            if (n.right != null) stack.push(n.right);
            if (n.left != null) stack.push(n.left);
        }
        return out.toString();
    }

    public TreeNode deserializeBST(String data) {
        if (data.isEmpty()) return null;
        String[] vals = data.split(",");
        TreeNode root = new TreeNode(Long.parseLong(vals[0]));
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        stack.push(root);
        for (int i = 1; i < vals.length; i++) {
            TreeNode node = new TreeNode(Long.parseLong(vals[i]));
            TreeNode parent = stack.peek();
            if (node.val < parent.val) {
                parent.left = node;
            } else {
                while (!stack.isEmpty() && stack.peek().val < node.val) parent = stack.pop();
                parent.right = node;
            }
            stack.push(node);
        }
        return root;
    }
}
