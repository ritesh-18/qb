// Copy List With Random Pointer.
// L1/L2 copyRandomList: interleave copies (A -> A' -> B -> B' ...), so the copy of X is X->next; set the
//    copies' random pointers, then unzip the lists, restoring the original. O(n) time, O(1) extra space.
// L3 copyRandomTree: iterative DFS creating a copy of every node in a hash map, then wire left, right and
//    random through the map. O(n) time, O(n) space.

class Solution {
public:
    RandomNode* copyRandomList(RandomNode* head) {
        if (!head) return nullptr;
        // 1. Insert each copy right after its original.
        for (RandomNode* n = head; n; n = n->next->next) n->next = new RandomNode(n->val, n->next);
        // 2. The copy of X is X->next.
        for (RandomNode* n = head; n; n = n->next->next) n->next->random = n->random ? n->random->next : nullptr;
        // 3. Separate the two lists.
        RandomNode* copyHead = head->next;
        for (RandomNode* n = head; n;) {
            RandomNode* copy = n->next;
            RandomNode* nextOriginal = copy->next;
            n->next = nextOriginal;
            copy->next = nextOriginal ? nextOriginal->next : nullptr;
            n = nextOriginal;
        }
        return copyHead;
    }

    RandomTreeNode* copyRandomTree(RandomTreeNode* root) {
        if (!root) return nullptr;
        unordered_map<RandomTreeNode*, RandomTreeNode*> copyOf;
        vector<RandomTreeNode*> stack{root};
        while (!stack.empty()) {
            RandomTreeNode* n = stack.back();
            stack.pop_back();
            copyOf[n] = new RandomTreeNode(n->val);
            if (n->left) stack.push_back(n->left);
            if (n->right) stack.push_back(n->right);
        }
        auto find = [&](RandomTreeNode* n) { return n ? copyOf.at(n) : nullptr; };
        for (auto& [orig, copy] : copyOf) {
            copy->left = find(orig->left);
            copy->right = find(orig->right);
            copy->random = orig->random && copyOf.count(orig->random) ? copyOf[orig->random] : nullptr;
        }
        return copyOf[root];
    }
};
