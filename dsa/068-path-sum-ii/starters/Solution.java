// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class TreeNode { long val; TreeNode left; TreeNode right; TreeNode(val, left, right) ... }
import java.util.*;

class Solution {
    /**
     * L1, L2. L1 + L2. Every root-to-leaf path whose values add up to `target`, left to right. L2: O(n + output), no recursion.
     */
    public int[][] pathSum(TreeNode root, int target) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3. How many downward paths (any start node, any end node below it) add up to `target`.
     */
    public long countPathSums(TreeNode root, int target) {
        throw new UnsupportedOperationException("TODO");
    }
}
