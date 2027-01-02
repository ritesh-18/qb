// 104 · Network Delay Time
// Dijkstra with a binary heap over a compressed adjacency list. O((V + E) log V).
// L3 shortestPath also records each node's predecessor to rebuild the path.

class Solution {
    static void checkNode(int x, int n) {
        if (x < 1 || x > n) throw invalid_argument("node is out of range");
    }

    // Distances from k (infinity = unreachable) and the predecessor of each node.
    static void dijkstra(const vector<vector<double>>& times, int n, int k, vector<double>& dist, vector<int>& prev) {
        if (n < 1) throw invalid_argument("n must be a positive integer");
        checkNode(k, n);
        vector<vector<pair<int, double>>> adj(n + 1);
        for (auto& t : times) {
            double u = t[0], v = t[1], w = t[2];
            if (u != floor(u) || v != floor(v)) throw invalid_argument("node must be an integer");
            checkNode((int)u, n);
            checkNode((int)v, n);
            if (!(w >= 0) || !isfinite(w)) throw invalid_argument("edge weight must be a finite number >= 0");
            adj[(int)u].push_back({(int)v, w});
        }
        dist.assign(n + 1, numeric_limits<double>::infinity());
        prev.assign(n + 1, -1);
        dist[k] = 0;
        using Item = pair<double, int>;
        priority_queue<Item, vector<Item>, greater<Item>> heap;
        heap.push({0, k});
        while (!heap.empty()) {
            auto [d, u] = heap.top();
            heap.pop();
            if (d > dist[u]) continue;  // stale entry
            for (auto [v, w] : adj[u]) {
                if (d + w < dist[v]) {
                    dist[v] = d + w;
                    prev[v] = u;
                    heap.push({dist[v], v});
                }
            }
        }
    }

public:
    double networkDelayTime(vector<vector<double>>& times, int n, int k) {
        vector<double> dist;
        vector<int> prev;
        dijkstra(times, n, k, dist, prev);
        double worst = 0;
        for (int i = 1; i <= n; i++) {
            if (isinf(dist[i])) return -1;
            worst = max(worst, dist[i]);
        }
        return worst;
    }

    optional<ShortestPathResult> shortestPath(vector<vector<double>>& times, int n, int k, int target) {
        if (n < 1) throw invalid_argument("n must be a positive integer");
        checkNode(target, n);
        vector<double> dist;
        vector<int> prev;
        dijkstra(times, n, k, dist, prev);
        if (isinf(dist[target])) return nullopt;
        ShortestPathResult res;
        res.time = dist[target];
        for (int v = target; v != -1; v = prev[v]) res.path.push_back(v);
        reverse(res.path.begin(), res.path.end());
        return res;
    }
};
