// L1, L2: a graph on n nodes is a tree iff it has exactly n - 1 edges and none closes a cycle;
//         check with union-find (union by size + path compression): O(E * alpha(n)).
// L3: the first edge whose endpoints are already connected is the redundant one: O(E * alpha(n)).
import java.util.*;

class Solution {
    public boolean validTree(int n, int[][] edges) {
        if (n < 1) throw new IllegalArgumentException("n must be at least 1, got " + n);
        for (int[] e : edges) {
            for (int x : e) {
                if (x < 0 || x >= n) throw new IllegalArgumentException("node " + x + " is outside 0.." + (n - 1));
            }
        }
        if (edges.length != n - 1) return false;
        UnionFind uf = new UnionFind(n);
        for (int[] e : edges) {
            if (!uf.union(e[0], e[1])) return false; // already connected: this edge closes a cycle
        }
        return true;
    }

    public int[] findRedundantConnection(int[][] edges) {
        int n = edges.length;
        if (n == 0) throw new IllegalArgumentException("edges must not be empty");
        for (int[] e : edges) {
            for (int x : e) {
                if (x < 1 || x > n) throw new IllegalArgumentException("node " + x + " is outside 1.." + n);
            }
        }
        UnionFind uf = new UnionFind(n + 1); // nodes are 1-based
        for (int[] e : edges) {
            if (!uf.union(e[0], e[1])) return new int[] {e[0], e[1]};
        }
        throw new IllegalArgumentException("no redundant edge found");
    }
}

class UnionFind {
    private final int[] parent;
    private final int[] size;
    private int sets;

    public UnionFind(int n) {
        if (n < 0) throw new IllegalArgumentException("bad size: " + n);
        parent = new int[n];
        size = new int[n];
        for (int i = 0; i < n; i++) {
            parent[i] = i;
            size[i] = 1;
        }
        sets = n;
    }

    private void check(int x) {
        if (x < 0 || x >= parent.length) {
            throw new IllegalArgumentException("element " + x + " is outside 0.." + (parent.length - 1));
        }
    }

    public int find(int x) {
        check(x);
        int root = x;
        while (parent[root] != root) root = parent[root];
        while (parent[x] != root) { // path compression
            int next = parent[x];
            parent[x] = root;
            x = next;
        }
        return root;
    }

    public boolean union(int a, int b) {
        int ra = find(a), rb = find(b);
        if (ra == rb) return false;
        if (size[ra] < size[rb]) { int t = ra; ra = rb; rb = t; } // union by size
        parent[rb] = ra;
        size[ra] += size[rb];
        sets--;
        return true;
    }

    public boolean connected(int a, int b) {
        return find(a) == find(b);
    }

    public int components() {
        return sets;
    }

    public int componentSize(int x) {
        return size[find(x)];
    }
}
