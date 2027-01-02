// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class TreeNode { int val; TreeNode left; TreeNode right; TreeNode(val, left, right) ... }
import java.util.*;

class Solution {
    /**
     * L1, L2. L1 + L2. Flattens the tree in place into a "linked list" in preorder, using `right` as next and `left = null`. L2: O(1) extra space.
     */
    public void flatten(TreeNode root) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3. Turns a BST into a sorted, circular, doubly linked list in place (left = prev, right = next). Returns the smallest node.
     */
    public TreeNode treeToDoublyList(TreeNode root) {
        throw new UnsupportedOperationException("TODO");
    }
}
