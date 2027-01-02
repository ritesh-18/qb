// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class TreeNode { long val; TreeNode left; TreeNode right; TreeNode(val, left, right) ... }
import java.util.*;

class Solution {
    /**
     * L1, L2. L1 + L2. Count nodes whose value is >= every value on the path from the root to them. L2: O(n), no recursion.
     */
    public int goodNodes(TreeNode root) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3. Count nodes that have AT MOST k ancestors with a strictly greater value.
     * k = 0 is the same as goodNodes. Throws RangeError if k is negative or not an integer.
     */
    public int goodNodesWithK(TreeNode root, int k) {
        throw new UnsupportedOperationException("TODO");
    }
}
