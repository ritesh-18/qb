// L1/L2 mergeTwoLists: splice nodes onto a dummy head, taking from `a` on ties (stable), O(m + n), O(1).
// L3 sortList: top-down merge sort: split at the middle with slow/fast pointers, sort the halves,
//   merge. O(n log n) time, O(log n) recursion depth.
import java.util.*;

class Solution {
    public ListNode mergeTwoLists(ListNode a, ListNode b) {
        ListNode dummy = new ListNode(0);
        ListNode tail = dummy;
        while (a != null && b != null) {
            if (a.val <= b.val) { // `<=` keeps equal values from `a` first: a stable merge
                tail.next = a;
                a = a.next;
            } else {
                tail.next = b;
                b = b.next;
            }
            tail = tail.next;
        }
        tail.next = a != null ? a : b; // the rest is already sorted
        return dummy.next;
    }

    public ListNode sortList(ListNode head) {
        if (head == null || head.next == null) return head;
        ListNode slow = head, fast = head;
        while (fast.next != null && fast.next.next != null) {
            slow = slow.next;
            fast = fast.next.next;
        }
        ListNode right = slow.next;
        slow.next = null; // cut the list in two
        return mergeTwoLists(sortList(head), sortList(right));
    }
}
