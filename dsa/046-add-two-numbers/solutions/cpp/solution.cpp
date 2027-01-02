// Add Two Numbers.
// L1 addTwoNumbers: walk both lists together with a carry, building a new list. O(m + n).
// L2 addTwoNumbersForward: copy the digits into two arrays, add from the end, and prepend each result
//    digit. O(m + n) time and space, no recursion.
// L3 multiplyTwoNumbers: grade-school multiplication; digit i times digit j lands in slot i + j.
//    O(m n) time, O(m + n) space.

namespace {

vector<int> digitsOf(ListNode* head) {
    vector<int> d;
    for (; head; head = head->next) d.push_back(head->val);
    return d;
}

}  // namespace

class Solution {
public:
    ListNode* addTwoNumbers(ListNode* a, ListNode* b) {
        ListNode dummy;
        ListNode* tail = &dummy;
        int carry = 0;
        while (a || b || carry) {
            int sum = (a ? a->val : 0) + (b ? b->val : 0) + carry;
            carry = sum / 10;
            tail = tail->next = new ListNode(sum % 10);
            if (a) a = a->next;
            if (b) b = b->next;
        }
        return dummy.next;
    }

    ListNode* addTwoNumbersForward(ListNode* a, ListNode* b) {
        vector<int> da = digitsOf(a), db = digitsOf(b);
        int i = (int)da.size() - 1, j = (int)db.size() - 1, carry = 0;
        ListNode* head = nullptr;
        while (i >= 0 || j >= 0 || carry) {
            int sum = (i >= 0 ? da[i--] : 0) + (j >= 0 ? db[j--] : 0) + carry;
            carry = sum / 10;
            head = new ListNode(sum % 10, head);  // prepend
        }
        return head;
    }

    ListNode* multiplyTwoNumbers(ListNode* a, ListNode* b) {
        vector<int> da = digitsOf(a), db = digitsOf(b);
        if (da.empty() || db.empty()) return nullptr;
        vector<int> out(da.size() + db.size(), 0);
        for (size_t i = 0; i < da.size(); i++) {
            int carry = 0;
            for (size_t j = 0; j < db.size(); j++) {
                int cur = out[i + j] + da[i] * db[j] + carry;
                out[i + j] = cur % 10;
                carry = cur / 10;
            }
            for (size_t k = i + db.size(); carry; k++) {
                int cur = out[k] + carry;
                out[k] = cur % 10;
                carry = cur / 10;
            }
        }
        // Least-significant first: leading zeros are at the end. Keep at least one digit.
        size_t len = out.size();
        while (len > 1 && out[len - 1] == 0) len--;
        ListNode dummy;
        ListNode* tail = &dummy;
        for (size_t k = 0; k < len; k++) tail = tail->next = new ListNode(out[k]);
        return dummy.next;
    }
};
