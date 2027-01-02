// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class ListNode { int val; ListNode next; ListNode(val, next) ... }
import java.util.*;

class Solution {
    /**
     * L1, L2. L1 + L2: reverse the whole list and return the new head. L2: iterative, O(1) extra space.
     */
    public ListNode reverseList(ListNode head) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L2. L2: reverse only positions left..right (1-indexed, inclusive) in one pass.
     * left must be an integer >= 1 and right an integer >= left, else RangeError.
     * If right is past the end, reverse up to the last node.
     */
    public ListNode reverseBetween(ListNode head, int left, int right) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3: is the list a palindrome? O(n) time, O(1) extra space, and the list must be unchanged afterwards.
     */
    public boolean isPalindrome(ListNode head) {
        throw new UnsupportedOperationException("TODO");
    }
}
