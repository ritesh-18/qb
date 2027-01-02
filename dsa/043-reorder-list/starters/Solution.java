// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class ListNode { int val; ListNode next; ListNode(val, next) ... }
import java.util.*;

class Solution {
    /**
     * L1, L2, L3. L1 + L2: rearrange L0 → L1 → ... → Ln into L0 → Ln → L1 → Ln-1 → L2 → ...
     * In place: the head stays the head, so nothing is returned.
     * L2: relink nodes (don't swap values), O(1) extra space, no recursion.
     */
    public void reorderList(ListNode head) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3: undo reorderList. Given a reordered list, restore the original order in place. O(n), O(1) extra space.
     */
    public void unreorderList(ListNode head) {
        throw new UnsupportedOperationException("TODO");
    }
}
