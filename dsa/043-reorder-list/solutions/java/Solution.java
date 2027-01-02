// L1/L2 reorderList: find the middle, reverse the second half, weave the halves together.
//   O(n) time, O(1) space, in place.
// L3 unreorderList: split even and odd positions (the first half in order, the second half
//   reversed), reverse the odd chain and append it. O(n) time, O(1) space.
import java.util.*;

class Solution {
    private static ListNode reverse(ListNode head) {
        ListNode prev = null, cur = head;
        while (cur != null) {
            ListNode next = cur.next;
            cur.next = prev;
            prev = cur;
            cur = next;
        }
        return prev;
    }

    public void reorderList(ListNode head) {
        if (head == null || head.next == null) return;
        ListNode slow = head, fast = head; // slow ends the first half (which gets the extra node)
        while (fast.next != null && fast.next.next != null) {
            slow = slow.next;
            fast = fast.next.next;
        }
        ListNode second = reverse(slow.next);
        slow.next = null;
        ListNode first = head;
        while (second != null) {
            ListNode firstNext = first.next, secondNext = second.next;
            first.next = second;
            second.next = firstNext;
            first = firstNext;
            second = secondNext;
        }
    }

    public void unreorderList(ListNode head) {
        if (head == null || head.next == null) return;
        ListNode oddHead = head.next;
        ListNode even = head, odd = oddHead;
        while (odd.next != null) {
            even.next = odd.next;
            even = odd.next;
            odd.next = even.next;
            if (odd.next == null) break;
            odd = odd.next;
        }
        odd.next = null;
        even.next = reverse(oddHead);
    }
}
