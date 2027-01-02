// L1 reverseList: iterative pointer reversal, O(n) time, O(1) space.
// L2 reverseBetween: walk to the node before `left`, then head-insert the segment's nodes, O(n), O(1).
// L3 isPalindrome: find the middle, reverse the second half, compare, and reverse it back so the
//   caller's list is unchanged. O(n) time, O(1) space.
import java.util.*;

class Solution {
    public ListNode reverseList(ListNode head) {
        ListNode prev = null, cur = head;
        while (cur != null) {
            ListNode next = cur.next;
            cur.next = prev;
            prev = cur;
            cur = next;
        }
        return prev;
    }

    public ListNode reverseBetween(ListNode head, int left, int right) {
        if (left < 1 || right < left) throw new IllegalArgumentException("invalid range " + left + ".." + right);
        ListNode dummy = new ListNode(0, head);
        ListNode before = dummy;
        for (int i = 1; i < left; i++) {
            if (before.next == null) return head; // left is past the end: nothing to reverse
            before = before.next;
        }
        ListNode first = before.next;
        if (first == null) return head;
        // Head insertion: repeatedly move the node after `first` to the front of the segment.
        for (int i = left; i < right && first.next != null; i++) {
            ListNode moved = first.next;
            first.next = moved.next;
            moved.next = before.next;
            before.next = moved;
        }
        return dummy.next;
    }

    public boolean isPalindrome(ListNode head) {
        if (head == null || head.next == null) return true;
        ListNode slow = head, fast = head; // slow stops at the middle (left middle if even)
        while (fast.next != null && fast.next.next != null) {
            slow = slow.next;
            fast = fast.next.next;
        }
        ListNode secondHead = reverseList(slow.next);
        boolean ok = true;
        for (ListNode a = head, b = secondHead; b != null; a = a.next, b = b.next) {
            if (a.val != b.val) {
                ok = false;
                break;
            }
        }
        slow.next = reverseList(secondHead); // restore the caller's list
        return ok;
    }
}
