// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct ListNode { int val; ListNode* next; ListNode(val, next); };
//
// Note: L3 is TypeScript/JavaScript-only in C++ for now (findCycle: a callback function).

class Solution {
public:
    // L1. L1: true if following `next` from head ever revisits a node.
    bool hasCycle(ListNode* head) {
        throw logic_error("TODO");
    }

    // L2. L2: the first node of the cycle, or null. O(1) extra space, list not modified.
    ListNode* detectCycle(ListNode* head) {
        throw logic_error("TODO");
    }
};
