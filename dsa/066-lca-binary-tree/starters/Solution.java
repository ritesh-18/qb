// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class TreeNode { int val; TreeNode left; TreeNode right; TreeNode(val, left, right) ... }
import java.util.*;

class Solution {
    /**
     * L1. L1. Lowest common ancestor of nodes p and q (compared by reference). Both are guaranteed to be in the tree.
     */
    public TreeNode lowestCommonAncestor(TreeNode root, TreeNode p, TreeNode q) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3. LCA of every node in `nodes`. Null if the list is empty or any node is not in the tree.
     */
    public TreeNode lcaOfNodes(TreeNode root, TreeNode[] nodes) {
        throw new UnsupportedOperationException("TODO");
    }
}

/**
 * L2. L2. Preprocess once, then answer many LCA queries in O(log n) each.
 */
class LCAIndex {
    public LCAIndex(TreeNode root) {
    }

    /**
     * The LCA of p and q, or null if either node is not in the tree.
     */
    public TreeNode query(TreeNode p, TreeNode q) {
        throw new UnsupportedOperationException("TODO");
    }
}
