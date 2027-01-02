// L1 removeNthFromEnd: two pointers n apart from a dummy head; one pass, O(n) time, O(1) space.
// L3 swapNodes: count the length, find the nodes at k and length - k + 1, relink them (adjacent
//   nodes handled separately). O(n) time, O(1) space.
// (L2 kthFromEnd takes a lazy iterator and is TypeScript-only for now.)
import java.util.*;

class Solution {
    private static void checkPositive(int k, String name) {
        if (k < 1) throw new IllegalArgumentException(name + " must be an integer >= 1, got " + k);
    }

    public ListNode removeNthFromEnd(ListNode head, int n) {
        checkPositive(n, "n");
        ListNode dummy = new ListNode(0, head);
        ListNode fast = dummy;
        for (int i = 0; i < n; i++) { // check n before changing anything
            if (fast.next == null) throw new IllegalArgumentException("n = " + n + " is larger than the list");
            fast = fast.next;
        }
        ListNode slow = dummy; // ends just before the node to remove
        while (fast.next != null) {
            fast = fast.next;
            slow = slow.next;
        }
        slow.next = slow.next.next;
        return dummy.next;
    }

    public ListNode swapNodes(ListNode head, int k) {
        checkPositive(k, "k");
        int length = 0;
        for (ListNode p = head; p != null; p = p.next) length++;
        if (k > length) throw new IllegalArgumentException("k = " + k + " is larger than the list (" + length + ")");
        int i = Math.min(k, length - k + 1), j = Math.max(k, length - k + 1); // 1-indexed positions
        if (i == j) return head;

        ListNode dummy = new ListNode(0, head);
        ListNode prevX = dummy;
        for (int p = 1; p < i; p++) prevX = prevX.next;
        ListNode prevY = prevX;
        for (int p = i; p < j; p++) prevY = prevY.next;
        ListNode x = prevX.next, y = prevY.next;

        if (x.next == y) { // adjacent: prevX -> x -> y -> rest becomes prevX -> y -> x -> rest
            x.next = y.next;
            y.next = x;
            prevX.next = y;
        } else {
            ListNode afterX = x.next;
            x.next = y.next;
            y.next = afterX;
            prevX.next = y;
            prevY.next = x;
        }
        return dummy.next;
    }
}
