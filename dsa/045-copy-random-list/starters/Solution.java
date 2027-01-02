// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class RandomNode { int val; RandomNode next; RandomNode random; RandomNode(val, next, random) ... }
//   class RandomTreeNode { int val; RandomTreeNode left; RandomTreeNode right; RandomTreeNode random; RandomTreeNode(val, left, right, random) ... }
import java.util.*;

class Solution {
    /**
     * L1, L2. L1 + L2: return a deep copy of the list. The copy has new nodes only; its `next` and
     * `random` pointers point into the copy, never into the original.
     * L2: O(1) extra space besides the copy itself (no Map), no recursion,
     * and the original list must be exactly as it was when you return.
     */
    public RandomNode copyRandomList(RandomNode head) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3: deep copy a binary tree whose nodes also have a `random` pointer to any node in the tree (or null).
     */
    public RandomTreeNode copyRandomTree(RandomTreeNode root) {
        throw new UnsupportedOperationException("TODO");
    }
}
