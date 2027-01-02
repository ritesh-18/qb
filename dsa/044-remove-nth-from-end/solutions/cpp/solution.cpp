// Remove Nth Node From End of List. (L2 kthFromEnd is not available in C++.)
// L1 removeNthFromEnd: move `fast` n nodes ahead (validating n before changing anything), then move
//    both pointers until fast is last. O(length) time, O(1) space.
// L3 swapNodes: count, find the nodes before positions k and length - k + 1, and relink (adjacent
//    nodes are a special case). O(length) time, O(1) space.

namespace {

void checkPositiveInt(int k, const string& name) {
    if (k < 1) throw RangeError(name + " must be an integer >= 1, got " + to_string(k));
}

}  // namespace

class Solution {
public:
    ListNode* removeNthFromEnd(ListNode* head, int n) {
        checkPositiveInt(n, "n");
        ListNode dummy(0, head);
        ListNode* fast = &dummy;
        for (int i = 0; i < n; i++) {
            if (!fast->next) throw RangeError("n = " + to_string(n) + " is larger than the list");
            fast = fast->next;
        }
        ListNode* slow = &dummy;  // ends just before the node to remove
        while (fast->next) {
            fast = fast->next;
            slow = slow->next;
        }
        slow->next = slow->next->next;
        return dummy.next;
    }

    ListNode* swapNodes(ListNode* head, int k) {
        checkPositiveInt(k, "k");
        long long length = 0;
        for (ListNode* p = head; p; p = p->next) length++;
        if (k > length)
            throw RangeError("k = " + to_string(k) + " is larger than the list (" + to_string(length) + ")");
        long long i = k, j = length - k + 1;  // 1-indexed positions of the two nodes
        if (i == j) return head;
        if (i > j) swap(i, j);

        ListNode dummy(0, head);
        ListNode* prevX = &dummy;
        for (long long p = 1; p < i; p++) prevX = prevX->next;
        ListNode* prevY = prevX;
        for (long long p = i; p < j; p++) prevY = prevY->next;
        ListNode *x = prevX->next, *y = prevY->next;

        if (x->next == y) {  // prevX -> x -> y -> rest  becomes  prevX -> y -> x -> rest
            x->next = y->next;
            y->next = x;
            prevX->next = y;
        } else {
            ListNode* afterX = x->next;
            x->next = y->next;
            y->next = afterX;
            prevX->next = y;
            prevY->next = x;
        }
        return dummy.next;
    }
};
