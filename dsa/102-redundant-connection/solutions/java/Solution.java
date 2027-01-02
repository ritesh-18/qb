// L1, L2: union-find over 1..n; the first edge joining two already-connected nodes is the answer
//         (the last such edge in input order, since exactly one cycle exists). O(n * alpha(n)).
// L3 (directed): find a node with two parents (candidate edges first/second). Skip `second` and
//     union the rest: if a cycle still appears, the culprit is `first` (or, with no two-parent node,
//     the cycle-closing edge); otherwise it is `second`. O(n * alpha(n)).
import java.util.*;

class Solution {
    private static int validate(int[][] edges) {
        int n = edges.length;
        if (n == 0) throw new IllegalArgumentException("edges must not be empty");
        for (int[] e : edges) {
            for (int x : e) {
                if (x < 1 || x > n) throw new IllegalArgumentException("node " + x + " is out of range [1, " + n + "]");
            }
        }
        return n;
    }

    public int[] findRedundantConnection(int[][] edges) {
        int n = validate(edges);
        Dsu dsu = new Dsu(n);
        for (int[] e : edges) {
            if (!dsu.union(e[0], e[1])) return new int[] {e[0], e[1]};
        }
        throw new IllegalStateException("no redundant edge: input is not a tree plus one edge");
    }

    public int[] findRedundantDirectedConnection(int[][] edges) {
        int n = validate(edges);
        int[] parentEdge = new int[n + 1];
        Arrays.fill(parentEdge, -1);
        int first = -1, second = -1;
        for (int i = 0; i < n; i++) {
            int child = edges[i][1];
            if (parentEdge[child] == -1) {
                parentEdge[child] = i;
            } else {
                first = parentEdge[child];
                second = i;
            }
        }
        Dsu dsu = new Dsu(n);
        for (int i = 0; i < n; i++) {
            if (i == second) continue;
            if (!dsu.union(edges[i][0], edges[i][1])) {
                int[] e = first == -1 ? edges[i] : edges[first];
                return new int[] {e[0], e[1]};
            }
        }
        return new int[] {edges[second][0], edges[second][1]};
    }

    /** Union-find over 1..n with union by size and iterative path compression. */
    private static final class Dsu {
        private final int[] parent, size;

        Dsu(int n) {
            parent = new int[n + 1];
            size = new int[n + 1];
            for (int i = 0; i <= n; i++) {
                parent[i] = i;
                size[i] = 1;
            }
        }

        int find(int x) {
            int r = x;
            while (parent[r] != r) r = parent[r];
            while (parent[x] != r) {
                int next = parent[x];
                parent[x] = r;
                x = next;
            }
            return r;
        }

        /** Returns false if a and b were already connected (the edge closes a cycle). */
        boolean union(int a, int b) {
            int ra = find(a), rb = find(b);
            if (ra == rb) return false;
            if (size[ra] < size[rb]) { int t = ra; ra = rb; rb = t; }
            parent[rb] = ra;
            size[ra] += size[rb];
            return true;
        }
    }
}
