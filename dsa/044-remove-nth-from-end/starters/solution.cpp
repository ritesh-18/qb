// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct ListNode { int val; ListNode* next; ListNode(val, next); };
//
// Note: L2 is TypeScript/JavaScript-only in C++ for now (kthFromEnd: a lazy iterator/generator).

class Solution {
public:
    // L1, L2. L1: remove the n-th node from the end (n = 1 is the last node) and return the new head.
    // n must be an integer with 1 <= n <= length, else RangeError (and the list is left unchanged).
    ListNode* removeNthFromEnd(ListNode* head, int n) {
        throw logic_error("TODO");
    }

    // L3. L3: swap the k-th node from the start with the k-th node from the end by relinking nodes
    // (not by swapping values). Returns the new head. RangeError unless 1 <= k <= length (integer).
    ListNode* swapNodes(ListNode* head, int k) {
        throw logic_error("TODO");
    }
};
