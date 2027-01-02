// L1, L2: dense Prim's algorithm on the complete Manhattan graph: O(n^2) time, O(n) memory, no edge list.
// L3: union the existing cables into groups first; inside Prim, points of the same group join for free.
import java.util.*;

class Solution {
    /** best[v] = cheapest cable from v to the tree so far; group (optional) makes same-group links free. */
    private static int densePrim(int[][] points, int[] group) {
        int n = points.length;
        if (n <= 1) return 0;
        long[] best = new long[n];
        Arrays.fill(best, Long.MAX_VALUE);
        boolean[] inTree = new boolean[n];
        best[0] = 0;
        long total = 0;
        for (int added = 0; added < n; added++) {
            int u = -1;
            for (int v = 0; v < n; v++) if (!inTree[v] && (u == -1 || best[v] < best[u])) u = v;
            inTree[u] = true;
            total += best[u];
            for (int v = 0; v < n; v++) {
                if (inTree[v]) continue;
                long d = group != null && group[v] == group[u]
                        ? 0
                        : Math.abs((long) points[u][0] - points[v][0]) + Math.abs((long) points[u][1] - points[v][1]);
                if (d < best[v]) best[v] = d;
            }
        }
        return (int) total;
    }

    public int minCostConnectPoints(int[][] points) {
        return densePrim(points, null);
    }

    public int minCostWithExisting(int[][] points, int[][] existing) {
        int n = points.length;
        int[] parent = new int[n];
        for (int i = 0; i < n; i++) parent[i] = i;
        for (int[] e : existing) {
            for (int i : e) {
                if (i < 0 || i >= n) throw new IllegalArgumentException("point index " + i + " is out of range [0, " + n + ")");
            }
            parent[find(parent, e[0])] = find(parent, e[1]);
        }
        int[] group = new int[n];
        for (int i = 0; i < n; i++) group[i] = find(parent, i);
        return densePrim(points, group);
    }

    private static int find(int[] parent, int x) {
        while (parent[x] != x) {
            parent[x] = parent[parent[x]]; // path halving
            x = parent[x];
        }
        return x;
    }
}
