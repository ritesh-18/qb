// L1 addTwoNumbers: walk both lists (least significant digit first) with a carry, O(m + n).
// L2 addTwoNumbersForward: most significant first: copy digits into arrays, add from the end,
//   and build the answer by prepending. O(m + n).
// L3 multiplyTwoNumbers: grade-school multiplication; digit i times digit j lands in slot i + j.
//   O(m * n).
import java.util.*;

class Solution {
    public ListNode addTwoNumbers(ListNode a, ListNode b) {
        ListNode dummy = new ListNode(0);
        ListNode tail = dummy;
        int carry = 0;
        while (a != null || b != null || carry != 0) {
            int sum = (a != null ? a.val : 0) + (b != null ? b.val : 0) + carry;
            carry = sum / 10;
            tail = tail.next = new ListNode(sum % 10);
            if (a != null) a = a.next;
            if (b != null) b = b.next;
        }
        return dummy.next;
    }

    private static int[] digits(ListNode head) {
        int n = 0;
        for (ListNode p = head; p != null; p = p.next) n++;
        int[] out = new int[n];
        int i = 0;
        for (ListNode p = head; p != null; p = p.next) out[i++] = p.val;
        return out;
    }

    public ListNode addTwoNumbersForward(ListNode a, ListNode b) {
        int[] da = digits(a), db = digits(b);
        int i = da.length - 1, j = db.length - 1, carry = 0;
        ListNode head = null;
        while (i >= 0 || j >= 0 || carry != 0) {
            int sum = (i >= 0 ? da[i--] : 0) + (j >= 0 ? db[j--] : 0) + carry;
            carry = sum / 10;
            head = new ListNode(sum % 10, head); // prepend
        }
        return head;
    }

    public ListNode multiplyTwoNumbers(ListNode a, ListNode b) {
        int[] da = digits(a), db = digits(b); // least significant first
        if (da.length == 0 || db.length == 0) return null;
        int[] out = new int[da.length + db.length];
        for (int i = 0; i < da.length; i++) {
            int carry = 0;
            for (int j = 0; j < db.length; j++) {
                int cur = out[i + j] + da[i] * db[j] + carry;
                out[i + j] = cur % 10;
                carry = cur / 10;
            }
            for (int k = i + db.length; carry != 0; k++) {
                int cur = out[k] + carry;
                out[k] = cur % 10;
                carry = cur / 10;
            }
        }
        int len = out.length; // leading zeros are at the end; keep at least one digit
        while (len > 1 && out[len - 1] == 0) len--;
        ListNode head = null;
        for (int k = len - 1; k >= 0; k--) head = new ListNode(out[k], head);
        return head;
    }
}
