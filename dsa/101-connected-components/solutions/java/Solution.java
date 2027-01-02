// L1, L2: union-find with union by size and iterative path compression; each union that merges
//         two sets reduces the count. O((n + E) * alpha(n)) time, no recursion.
// L3: the same structure, recording the component count after every edge.
import java.util.*;

class Solution {
    public int countComponents(int n, int[][] edges) {
        UnionFind uf = new UnionFind(n);
        for (int[] e : edges) uf.union(e[0], e[1]);
        return uf.count();
    }

    public int[] componentsAfterEach(int n, int[][] edges) {
        UnionFind uf = new UnionFind(n);
        int[] out = new int[edges.length];
        for (int i = 0; i < edges.length; i++) {
            uf.union(edges[i][0], edges[i][1]);
            out[i] = uf.count();
        }
        return out;
    }
}

class UnionFind {
    private final int[] parent;
    private final int[] size;
    private int components;

    public UnionFind(int n) {
        if (n < 0) throw new IllegalArgumentException("n must be a non-negative integer, got " + n);
        parent = new int[n];
        size = new int[n];
        for (int i = 0; i < n; i++) {
            parent[i] = i;
            size[i] = 1;
        }
        components = n;
    }

    private void check(int x) {
        if (x < 0 || x >= parent.length) {
            throw new IllegalArgumentException("node " + x + " is out of range [0, " + parent.length + ")");
        }
    }

    public int find(int x) {
        check(x);
        int root = x;
        while (parent[root] != root) root = parent[root];
        while (parent[x] != root) {
            int next = parent[x];
            parent[x] = root;
            x = next;
        }
        return root;
    }

    public boolean union(int a, int b) {
        int ra = find(a), rb = find(b);
        if (ra == rb) return false;
        if (size[ra] < size[rb]) { int t = ra; ra = rb; rb = t; }
        parent[rb] = ra; // attach the smaller tree under the larger
        size[ra] += size[rb];
        components--;
        return true;
    }

    public boolean connected(int a, int b) {
        return find(a) == find(b);
    }

    public int count() {
        return components;
    }
}
