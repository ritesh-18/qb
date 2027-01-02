// Merge K Sorted Lists. (L3 mergeSortedStreams is not available in C++.)
// L1/L2 mergeKLists: a min-heap holding the current head of each non-empty list (at most k nodes);
//    pop the smallest, append it, push its successor. O(N log k) time, O(k) space.

class Solution {
public:
    ListNode* mergeKLists(vector<ListNode*>& lists) {
        auto greaterVal = [](ListNode* a, ListNode* b) { return a->val > b->val; };
        priority_queue<ListNode*, vector<ListNode*>, decltype(greaterVal)> heap(greaterVal);
        for (ListNode* head : lists)
            if (head) heap.push(head);
        ListNode dummy;
        ListNode* tail = &dummy;
        while (!heap.empty()) {
            ListNode* node = heap.top();
            heap.pop();
            tail = tail->next = node;
            if (node->next) heap.push(node->next);
        }
        tail->next = nullptr;
        return dummy.next;
    }
};
