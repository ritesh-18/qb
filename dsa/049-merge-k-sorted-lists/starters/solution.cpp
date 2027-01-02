// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct ListNode { int val; ListNode* next; ListNode(val, next); };
//
// Note: L3 is TypeScript/JavaScript-only in C++ for now (mergeSortedStreams: it is a generator).

class Solution {
public:
    // L1, L2. L1 + L2: merge k sorted lists into one sorted list by relinking the existing nodes.
    // L2: O(N log k) time, where N is the total number of nodes.
    ListNode* mergeKLists(vector<ListNode*>& lists) {
        throw logic_error("TODO");
    }
};
