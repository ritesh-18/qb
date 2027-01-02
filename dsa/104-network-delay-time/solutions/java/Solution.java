// L1, L2: Dijkstra from k with a binary heap over a CSR adjacency list; the answer is the largest
//         finite distance, or -1 if some node is unreachable. O((V + E) log V).
// L3: the same Dijkstra with predecessor links; walk back from the target to build the path.
import java.util.*;

class Solution {
    private static void checkNode(int x, int n, String what) {
        if (x < 1 || x > n) throw new IllegalArgumentException(what + " " + x + " is out of range [1, " + n + "]");
    }

    /** Dijkstra from k: fills dist (Infinity = unreachable) and prev (predecessor, -1 = none). */
    private static void dijkstra(double[][] times, int n, int k, double[] dist, int[] prev) {
        if (n < 1) throw new IllegalArgumentException("n must be a positive integer, got " + n);
        checkNode(k, n, "start node");
        int[] head = new int[n + 2];
        for (double[] t : times) {
            if (t[0] != Math.floor(t[0]) || t[1] != Math.floor(t[1])) throw new IllegalArgumentException("node ids must be integers");
            checkNode((int) t[0], n, "node");
            checkNode((int) t[1], n, "node");
            if (!(t[2] >= 0) || Double.isInfinite(t[2])) {
                throw new IllegalArgumentException("edge weight must be a finite number >= 0, got " + t[2]);
            }
            head[(int) t[0] + 1]++;
        }
        for (int i = 1; i <= n + 1; i++) head[i] += head[i - 1];
        int[] to = new int[times.length];
        double[] wt = new double[times.length];
        int[] fill = head.clone();
        for (double[] t : times) {
            int at = fill[(int) t[0]]++;
            to[at] = (int) t[1];
            wt[at] = t[2];
        }
        Arrays.fill(dist, Double.POSITIVE_INFINITY);
        Arrays.fill(prev, -1);
        dist[k] = 0;
        PriorityQueue<double[]> heap = new PriorityQueue<>((a, b) -> Double.compare(a[0], b[0])); // {dist, node}
        heap.add(new double[] {0, k});
        while (!heap.isEmpty()) {
            double[] top = heap.poll();
            double d = top[0];
            int u = (int) top[1];
            if (d > dist[u]) continue; // stale entry: u was already settled with a shorter distance
            for (int e = head[u]; e < head[u + 1]; e++) {
                int v = to[e];
                double nd = d + wt[e];
                if (nd < dist[v]) {
                    dist[v] = nd;
                    prev[v] = u;
                    heap.add(new double[] {nd, v});
                }
            }
        }
    }

    public double networkDelayTime(double[][] times, int n, int k) {
        double[] dist = new double[Math.max(n, 0) + 1];
        int[] prev = new int[Math.max(n, 0) + 1];
        dijkstra(times, n, k, dist, prev);
        double worst = 0;
        for (int i = 1; i <= n; i++) {
            if (dist[i] == Double.POSITIVE_INFINITY) return -1;
            worst = Math.max(worst, dist[i]);
        }
        return worst;
    }

    public ShortestPathResult shortestPath(double[][] times, int n, int k, int target) {
        if (n < 1) throw new IllegalArgumentException("n must be a positive integer, got " + n);
        checkNode(target, n, "target");
        double[] dist = new double[n + 1];
        int[] prev = new int[n + 1];
        dijkstra(times, n, k, dist, prev);
        if (dist[target] == Double.POSITIVE_INFINITY) return null;
        List<Integer> path = new ArrayList<>();
        for (int v = target; v != -1; v = prev[v]) path.add(v);
        Collections.reverse(path);
        return new ShortestPathResult((int) dist[target], path.stream().mapToInt(Integer::intValue).toArray());
    }
}
