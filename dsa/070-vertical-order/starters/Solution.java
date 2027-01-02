// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class TreeNode { int val; TreeNode left; TreeNode right; TreeNode(val, left, right) ... }
import java.util.*;

class Solution {
    /**
     * L1, L2. L1 + L2. Values column by column, left to right; inside a column top to bottom, ties left to right. L2: O(n), deep trees.
     */
    public int[][] verticalOrder(TreeNode root) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3. Like verticalOrder, but nodes in the same row and column are sorted by value.
     */
    public int[][] verticalTraversal(TreeNode root) {
        throw new UnsupportedOperationException("TODO");
    }
}
