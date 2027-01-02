// L1/L2 reverseKGroup: for each full group of k nodes, reverse it in place onto the node after the
//   group, then link it to the previous group. O(n) time, O(1) space.
// L3 reverseKGroupFromEnd: groups counted from the tail leave n % k nodes at the front; skip them
//   and reuse the same routine. O(n) time, O(1) space.
import java.util.*;

class Solution {
    private static void checkK(int k) {
        if (k < 1) throw new IllegalArgumentException("k must be an integer >= 1, got " + k);
    }

    /** Reverses every full group of k nodes after `before`, in place. */
    private static void reverseGroupsAfter(ListNode before, int k) {
        ListNode groupPrev = before;
        while (true) {
            ListNode kth = groupPrev;
            for (int i = 0; i < k && kth != null; i++) kth = kth.next;
            if (kth == null) return; // fewer than k nodes left: leave them as they are

            ListNode groupNext = kth.next;
            ListNode first = groupPrev.next; // becomes the group's last node
            ListNode prev = groupNext, cur = first; // reverse onto groupNext, so it stays linked
            while (cur != groupNext) {
                ListNode next = cur.next;
                cur.next = prev;
                prev = cur;
                cur = next;
            }
            groupPrev.next = kth;
            groupPrev = first;
        }
    }

    public ListNode reverseKGroup(ListNode head, int k) {
        checkK(k);
        if (k == 1) return head;
        ListNode dummy = new ListNode(0, head);
        reverseGroupsAfter(dummy, k);
        return dummy.next;
    }

    public ListNode reverseKGroupFromEnd(ListNode head, int k) {
        checkK(k);
        if (k == 1) return head;
        int n = 0;
        for (ListNode p = head; p != null; p = p.next) n++;
        ListNode dummy = new ListNode(0, head);
        ListNode before = dummy;
        for (int i = 0; i < n % k; i++) before = before.next;
        reverseGroupsAfter(before, k);
        return dummy.next;
    }
}
