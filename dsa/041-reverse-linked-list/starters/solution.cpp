// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct ListNode { int val; ListNode* next; ListNode(val, next); };

class Solution {
public:
    // L1, L2. L1 + L2: reverse the whole list and return the new head. L2: iterative, O(1) extra space.
    ListNode* reverseList(ListNode* head) {
        throw logic_error("TODO");
    }

    // L2. L2: reverse only positions left..right (1-indexed, inclusive) in one pass.
    // left must be an integer >= 1 and right an integer >= left, else RangeError.
    // If right is past the end, reverse up to the last node.
    ListNode* reverseBetween(ListNode* head, int left, int right) {
        throw logic_error("TODO");
    }

    // L3. L3: is the list a palindrome? O(n) time, O(1) extra space, and the list must be unchanged afterwards.
    bool isPalindrome(ListNode* head) {
        throw logic_error("TODO");
    }
};
