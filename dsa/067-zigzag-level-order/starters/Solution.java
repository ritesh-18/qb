// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class TreeNode { int val; TreeNode left; TreeNode right; TreeNode(val, left, right) ... }
//   class NaryNode { int val; List<NaryNode> children; NaryNode(val, children) ... }
import java.util.*;

class Solution {
    /**
     * L1, L2. L1 + L2. Level order, alternating left→right and right→left, starting left→right. L2: O(n).
     */
    public int[][] zigzagLevelOrder(TreeNode root) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3. The same zigzag for an N-ary tree.
     */
    public int[][] zigzagNary(NaryNode root) {
        throw new UnsupportedOperationException("TODO");
    }
}
