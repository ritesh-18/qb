// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class ListNode { int val; ListNode next; ListNode(val, next) ... }
//
// Note: L2 is TypeScript/JavaScript-only in Java for now (kthFromEnd: a lazy iterator/generator).
import java.util.*;

class Solution {
    /**
     * L1, L2. L1: remove the n-th node from the end (n = 1 is the last node) and return the new head.
     * n must be an integer with 1 <= n <= length, else RangeError (and the list is left unchanged).
     */
    public ListNode removeNthFromEnd(ListNode head, int n) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3: swap the k-th node from the start with the k-th node from the end by relinking nodes
     * (not by swapping values). Returns the new head. RangeError unless 1 <= k <= length (integer).
     */
    public ListNode swapNodes(ListNode head, int k) {
        throw new UnsupportedOperationException("TODO");
    }
}
