// Reverse Linked List.
// L1/L2 reverseList: walk once, pointing each node back at its predecessor. O(n) time, O(1) space.
// L2 reverseBetween: "head insertion" inside the segment, one pass. O(right) time, O(1) space.
// L3 isPalindrome: find the middle, reverse the second half, compare, then reverse it back so the
//    list is unchanged. O(n) time, O(1) space.

class Solution {
public:
    ListNode* reverseList(ListNode* head) {
        ListNode* prev = nullptr;
        while (head) {
            ListNode* next = head->next;
            head->next = prev;
            prev = head;
            head = next;
        }
        return prev;
    }

    ListNode* reverseBetween(ListNode* head, int left, int right) {
        if (left < 1 || right < left)
            throw RangeError("invalid range " + to_string(left) + ".." + to_string(right));
        ListNode dummy(0, head);
        ListNode* before = &dummy;
        for (int i = 1; i < left; i++) {
            if (!before->next) return head;  // left is past the end: nothing to reverse
            before = before->next;
        }
        ListNode* first = before->next;
        if (!first) return head;
        // Repeatedly move the node after `first` to the front of the segment.
        for (int i = left; i < right && first->next; i++) {
            ListNode* moved = first->next;
            first->next = moved->next;
            moved->next = before->next;
            before->next = moved;
        }
        return dummy.next;
    }

    bool isPalindrome(ListNode* head) {
        if (!head || !head->next) return true;
        ListNode *slow = head, *fast = head;  // slow stops at the middle (left middle if even)
        while (fast->next && fast->next->next) {
            slow = slow->next;
            fast = fast->next->next;
        }
        ListNode* secondHead = reverseList(slow->next);
        bool ok = true;
        for (ListNode *a = head, *b = secondHead; b; a = a->next, b = b->next)
            if (a->val != b->val) {
                ok = false;
                break;
            }
        slow->next = reverseList(secondHead);  // restore the caller's list
        return ok;
    }
};
