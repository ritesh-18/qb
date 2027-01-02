// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class TreeNode { int val; TreeNode left; TreeNode right; TreeNode(val, left, right) ... }
import java.util.*;

class Solution {
    /**
     * L1, L2. L1 + L2. The value you'd see on each level looking at the tree from the right, top to bottom. L2: O(n), no recursion.
     */
    public int[] rightSideView(TreeNode root) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3. Values grouped by column, leftmost column first; within a column top to bottom, ties left to right.
     */
    public int[][] verticalOrder(TreeNode root) {
        throw new UnsupportedOperationException("TODO");
    }
}
