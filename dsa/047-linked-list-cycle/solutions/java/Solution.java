// L1 hasCycle: Floyd's tortoise and hare; in a cycle the hare gains one step per round. O(n), O(1).
// L2 detectCycle: after they meet, a pointer from the head and one from the meeting point, both
//   stepping once, meet at the cycle start. O(n), O(1).
// (L3 findCycle takes a callback function and is TypeScript-only for now.)
import java.util.*;

class Solution {
    public boolean hasCycle(ListNode head) {
        ListNode slow = head, fast = head;
        while (fast != null && fast.next != null) {
            slow = slow.next;
            fast = fast.next.next;
            if (slow == fast) return true;
        }
        return false;
    }

    public ListNode detectCycle(ListNode head) {
        ListNode slow = head, fast = head;
        while (fast != null && fast.next != null) {
            slow = slow.next;
            fast = fast.next.next;
            if (slow == fast) {
                ListNode a = head, b = slow;
                while (a != b) {
                    a = a.next;
                    b = b.next;
                }
                return a;
            }
        }
        return null;
    }
}
