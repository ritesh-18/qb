// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct RandomNode { int val; RandomNode* next; RandomNode* random; RandomNode(val, next, random); };
//   struct RandomTreeNode { int val; RandomTreeNode* left; RandomTreeNode* right; RandomTreeNode* random; RandomTreeNode(val, left, right, random); };

class Solution {
public:
    // L1, L2. L1 + L2: return a deep copy of the list. The copy has new nodes only; its `next` and
    // `random` pointers point into the copy, never into the original.
    // L2: O(1) extra space besides the copy itself (no Map), no recursion,
    // and the original list must be exactly as it was when you return.
    RandomNode* copyRandomList(RandomNode* head) {
        throw logic_error("TODO");
    }

    // L3. L3: deep copy a binary tree whose nodes also have a `random` pointer to any node in the tree (or null).
    RandomTreeNode* copyRandomTree(RandomTreeNode* root) {
        throw logic_error("TODO");
    }
};
