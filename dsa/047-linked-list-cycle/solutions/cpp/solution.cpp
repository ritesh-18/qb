// Linked List Cycle (Floyd's tortoise and hare). (L3 findCycle is not available in C++.)
// L1 hasCycle: in a cycle the hare gains one step per round, so it lands on the tortoise.
//    O(n) time, O(1) space.
// L2 detectCycle: after they meet, a pointer from head and one from the meeting point, both moving one
//    step, meet at the cycle start. O(n) time, O(1) space, list not modified.

class Solution {
public:
    bool hasCycle(ListNode* head) {
        ListNode *slow = head, *fast = head;
        while (fast && fast->next) {
            slow = slow->next;
            fast = fast->next->next;
            if (slow == fast) return true;
        }
        return false;
    }

    ListNode* detectCycle(ListNode* head) {
        ListNode *slow = head, *fast = head;
        while (fast && fast->next) {
            slow = slow->next;
            fast = fast->next->next;
            if (slow == fast) {
                ListNode* a = head;
                while (a != slow) {
                    a = a->next;
                    slow = slow->next;
                }
                return a;
            }
        }
        return nullptr;
    }
};
