// L1/L2 copyRandomList: interleave copies (A -> A' -> B -> B' ...), set each copy's random to
//   original.random.next, then unweave. O(n) time, O(1) extra space.
// L3 copyRandomTree: iterative DFS creating a copy of every node in an identity map, then wire
//   left/right/random through the map. O(n) time and space.
import java.util.*;

class Solution {
    public RandomNode copyRandomList(RandomNode head) {
        if (head == null) return null;
        // 1. Insert each copy right after its original.
        for (RandomNode n = head; n != null; n = n.next.next) n.next = new RandomNode(n.val, n.next, null);
        // 2. The copy of X is X.next.
        for (RandomNode n = head; n != null; n = n.next.next) n.next.random = n.random != null ? n.random.next : null;
        // 3. Separate the lists, restoring the original's next pointers.
        RandomNode copyHead = head.next;
        for (RandomNode n = head; n != null; ) {
            RandomNode copy = n.next, nextOriginal = copy.next;
            n.next = nextOriginal;
            copy.next = nextOriginal != null ? nextOriginal.next : null;
            n = nextOriginal;
        }
        return copyHead;
    }

    public RandomTreeNode copyRandomTree(RandomTreeNode root) {
        if (root == null) return null;
        Map<RandomTreeNode, RandomTreeNode> copyOf = new IdentityHashMap<>();
        ArrayDeque<RandomTreeNode> stack = new ArrayDeque<>();
        stack.push(root);
        while (!stack.isEmpty()) { // pass 1: a copy of every node (iterative, so deep trees are fine)
            RandomTreeNode n = stack.pop();
            copyOf.put(n, new RandomTreeNode(n.val));
            if (n.left != null) stack.push(n.left);
            if (n.right != null) stack.push(n.right);
        }
        for (Map.Entry<RandomTreeNode, RandomTreeNode> e : copyOf.entrySet()) { // pass 2: wire pointers
            RandomTreeNode orig = e.getKey(), copy = e.getValue();
            copy.left = orig.left != null ? copyOf.get(orig.left) : null;
            copy.right = orig.right != null ? copyOf.get(orig.right) : null;
            copy.random = orig.random != null ? copyOf.get(orig.random) : null;
        }
        return copyOf.get(root);
    }
}
