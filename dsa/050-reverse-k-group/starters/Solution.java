// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class ListNode { int val; ListNode next; ListNode(val, next) ... }
import java.util.*;

class Solution {
    /**
     * L1, L2. L1 + L2: reverse the nodes in each consecutive group of k, counting from the head.
     * A final group shorter than k keeps its order. k must be an integer >= 1 (else RangeError).
     * L2: relink nodes (don't swap values), O(1) extra space, no recursion.
     */
    public ListNode reverseKGroup(ListNode head, int k) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3: same, but groups are counted from the TAIL, so the short group is at the front.
     */
    public ListNode reverseKGroupFromEnd(ListNode head, int k) {
        throw new UnsupportedOperationException("TODO");
    }
}
