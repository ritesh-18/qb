// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct ListNode { int val; ListNode* next; ListNode(val, next); };

class Solution {
public:
    // L1, L2. L1 + L2: reverse the nodes in each consecutive group of k, counting from the head.
    // A final group shorter than k keeps its order. k must be an integer >= 1 (else RangeError).
    // L2: relink nodes (don't swap values), O(1) extra space, no recursion.
    ListNode* reverseKGroup(ListNode* head, int k) {
        throw logic_error("TODO");
    }

    // L3. L3: same, but groups are counted from the TAIL, so the short group is at the front.
    ListNode* reverseKGroupFromEnd(ListNode* head, int k) {
        throw logic_error("TODO");
    }
};
