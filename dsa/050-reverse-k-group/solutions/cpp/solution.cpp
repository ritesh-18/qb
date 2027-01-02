// Reverse Nodes in k-Group.
// L1/L2 reverseKGroup: for each full group of k after `groupPrev`, reverse it onto the node after the
//    group, then relink. O(n) time, O(1) space, no recursion.
// L3 reverseKGroupFromEnd: counting from the tail puts the short group (n % k nodes) at the front:
//    skip it, then every remaining group is full. O(n) time, O(1) space.

namespace {

void checkK(int k) {
    if (k < 1) throw RangeError("k must be an integer >= 1, got " + to_string(k));
}

// Reverses every full group of k nodes after `before`, in place.
void reverseGroupsAfter(ListNode* before, int k) {
    ListNode* groupPrev = before;
    for (;;) {
        ListNode* kth = groupPrev;
        for (int i = 0; i < k && kth; i++) kth = kth->next;
        if (!kth) return;  // fewer than k nodes left

        ListNode* groupNext = kth->next;
        ListNode* first = groupPrev->next;  // becomes the group's last node
        // Reverse onto groupNext, so the reversed group is already linked to the rest.
        ListNode *prev = groupNext, *cur = first;
        while (cur != groupNext) {
            ListNode* next = cur->next;
            cur->next = prev;
            prev = cur;
            cur = next;
        }
        groupPrev->next = kth;
        groupPrev = first;
    }
}

}  // namespace

class Solution {
public:
    ListNode* reverseKGroup(ListNode* head, int k) {
        checkK(k);
        if (k == 1) return head;
        ListNode dummy(0, head);
        reverseGroupsAfter(&dummy, k);
        return dummy.next;
    }

    ListNode* reverseKGroupFromEnd(ListNode* head, int k) {
        checkK(k);
        if (k == 1) return head;
        long long n = 0;
        for (ListNode* p = head; p; p = p->next) n++;
        ListNode dummy(0, head);
        ListNode* before = &dummy;
        for (long long i = 0; i < n % k; i++) before = before->next;
        reverseGroupsAfter(before, k);
        return dummy.next;
    }
};
