// Reorder List.
// L1/L2 reorderList: find the middle, reverse the second half, weave the halves together.
//    O(n) time, O(1) space, no recursion.
// L3 unreorderList: even positions are the first half in order, odd positions the second half reversed:
//    unzip them, reverse the odd list and append it. O(n) time, O(1) space.

class Solution {
    static ListNode* reverse(ListNode* head) {
        ListNode* prev = nullptr;
        while (head) {
            ListNode* next = head->next;
            head->next = prev;
            prev = head;
            head = next;
        }
        return prev;
    }

public:
    void reorderList(ListNode* head) {
        if (!head || !head->next) return;
        ListNode *slow = head, *fast = head;  // first half gets the extra node
        while (fast->next && fast->next->next) {
            slow = slow->next;
            fast = fast->next->next;
        }
        ListNode* second = reverse(slow->next);
        slow->next = nullptr;
        for (ListNode* first = head; second;) {
            ListNode* firstNext = first->next;
            ListNode* secondNext = second->next;
            first->next = second;
            second->next = firstNext;
            first = firstNext;
            second = secondNext;
        }
    }

    void unreorderList(ListNode* head) {
        if (!head || !head->next) return;
        ListNode* oddHead = head->next;
        ListNode *even = head, *odd = oddHead;
        while (odd->next) {
            even->next = odd->next;
            even = odd->next;
            odd->next = even->next;
            if (!odd->next) break;
            odd = odd->next;
        }
        odd->next = nullptr;
        even->next = reverse(oddHead);
    }
};
