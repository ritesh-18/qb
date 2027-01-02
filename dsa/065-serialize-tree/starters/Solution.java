// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class TreeNode { long val; TreeNode left; TreeNode right; TreeNode(val, left, right) ... }
import java.util.*;

class Solution {
    /**
     * L1, L2. L1 + L2. Turns any binary tree into a string. You choose the format. L2: O(n), no recursion.
     */
    public String serialize(TreeNode root) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L1. L1 + L2. Rebuilds the tree from the output of `serialize`.
     */
    public TreeNode deserialize(String data) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3. Compact format for a BST: preorder values joined by "," with no null markers ("" for an empty tree).
     */
    public String serializeBST(TreeNode root) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3. Rebuilds a BST from the output of `serializeBST`, in O(n).
     */
    public TreeNode deserializeBST(String data) {
        throw new UnsupportedOperationException("TODO");
    }
}
