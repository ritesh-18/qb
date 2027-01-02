// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class ListNode { int val; ListNode next; ListNode(val, next) ... }
import java.util.*;

class Solution {
    /**
     * L1, L2. L1 + L2: merge two lists that are each sorted ascending into one sorted list.
     * Reuse the input nodes. On equal values, nodes from `a` come first (stable).
     * L2: iterative, O(1) extra space, works on 200,000 + 200,000 nodes.
     */
    public ListNode mergeTwoLists(ListNode a, ListNode b) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3: sort an unsorted list ascending in O(n log n), stable, reusing the nodes.
     */
    public ListNode sortList(ListNode head) {
        throw new UnsupportedOperationException("TODO");
    }
}
