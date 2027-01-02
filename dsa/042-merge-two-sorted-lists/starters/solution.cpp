// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct ListNode { int val; ListNode* next; ListNode(val, next); };

class Solution {
public:
    // L1, L2. L1 + L2: merge two lists that are each sorted ascending into one sorted list.
    // Reuse the input nodes. On equal values, nodes from `a` come first (stable).
    // L2: iterative, O(1) extra space, works on 200,000 + 200,000 nodes.
    ListNode* mergeTwoLists(ListNode* a, ListNode* b) {
        throw logic_error("TODO");
    }

    // L3. L3: sort an unsorted list ascending in O(n log n), stable, reusing the nodes.
    ListNode* sortList(ListNode* head) {
        throw logic_error("TODO");
    }
};
