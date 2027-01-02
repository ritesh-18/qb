// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class TreeNode { long val; TreeNode left; TreeNode right; TreeNode(val, left, right) ... }
import java.util.*;

class Solution {
    /**
     * L1, L2. L1 + L2. Values level by level, each level left to right. L2: O(n), works for 100,000-deep and very wide trees.
     */
    public long[][] levelOrder(TreeNode root) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3. Like levelOrder, but level 0 goes left to right, level 1 right to left, and so on.
     */
    public int[][] zigzagLevelOrder(TreeNode root) {
        throw new UnsupportedOperationException("TODO");
    }
}
