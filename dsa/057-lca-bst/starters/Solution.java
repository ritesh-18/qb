// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class TreeNode { long val; TreeNode left; TreeNode right; TreeNode(val, left, right) ... }
import java.util.*;

class Solution {
    /**
     * L1, L2. L1 + L2. LCA of the nodes with values p and q in a BST (both are present). L2: O(h) time, O(1) extra space.
     */
    public TreeNode lcaBST(TreeNode root, long p, int q) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3. LCA in an ordinary binary tree (not a BST) with unique values. null if p or q is not in the tree.
     */
    public TreeNode lcaBinaryTree(TreeNode root, int p, int q) {
        throw new UnsupportedOperationException("TODO");
    }
}
