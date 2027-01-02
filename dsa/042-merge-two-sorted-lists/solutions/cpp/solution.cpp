// Merge Two Sorted Lists.
// L1/L2 mergeTwoLists: splice nodes onto a dummy tail; `<=` keeps equal values from `a` first (stable).
//    O(m + n) time, O(1) space.
// L3 sortList: bottom-up merge sort (runs of width 1, 2, 4, ...), stable, iterative.
//    O(n log n) time, O(1) extra space.

class Solution {
    // Cuts the list after n nodes and returns the rest.
    static ListNode* split(ListNode* head, long long n) {
        for (long long i = 1; head && i < n; i++) head = head->next;
        if (!head) return nullptr;
        ListNode* rest = head->next;
        head->next = nullptr;
        return rest;
    }

public:
    ListNode* mergeTwoLists(ListNode* a, ListNode* b) {
        ListNode dummy;
        ListNode* tail = &dummy;
        while (a && b) {
            if (a->val <= b->val) {
                tail->next = a;
                a = a->next;
            } else {
                tail->next = b;
                b = b->next;
            }
            tail = tail->next;
        }
        tail->next = a ? a : b;  // the rest is already sorted
        return dummy.next;
    }

    ListNode* sortList(ListNode* head) {
        long long length = 0;
        for (ListNode* p = head; p; p = p->next) length++;
        ListNode dummy(0, head);
        for (long long width = 1; width < length; width *= 2) {
            ListNode* tail = &dummy;
            ListNode* cur = dummy.next;
            while (cur) {
                ListNode* left = cur;
                ListNode* right = split(left, width);
                cur = split(right, width);
                tail->next = mergeTwoLists(left, right);
                while (tail->next) tail = tail->next;
            }
        }
        return dummy.next;
    }
};
