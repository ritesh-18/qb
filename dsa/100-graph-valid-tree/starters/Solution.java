// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
import java.util.*;

class Solution {
    /**
     * L1, L2.
     */
    public boolean validTree(int n, int[][] edges) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3.
     */
    public int[] findRedundantConnection(int[][] edges) {
        throw new UnsupportedOperationException("TODO");
    }
}

/**
 * L2.
 */
class UnionFind {
    public UnionFind(int n) {
    }

    /**
     * The representative (root) of x's set.
     */
    public int find(int x) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * Merge the sets of a and b. Returns false if they were already in the same set.
     */
    public boolean union(int a, int b) {
        throw new UnsupportedOperationException("TODO");
    }

    public boolean connected(int a, int b) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * Number of separate sets.
     */
    public int components() { // a getter in TypeScript
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * Number of elements in x's set.
     */
    public int componentSize(int x) {
        throw new UnsupportedOperationException("TODO");
    }
}
