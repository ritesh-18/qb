// 106 · Min Cost to Connect All Points
// Dense Prim's algorithm: O(n²) time, O(n) memory, no edge list.
// L3 minCostWithExisting: union-find groups the points already joined by cables; points
//    in the same group connect for free.

class Solution {
    // best[v] = cheapest cable from v to the tree. group (optional): same id joins for free.
    static long long densePrim(const vector<vector<int>>& points, const vector<int>* group) {
        int n = points.size();
        if (n <= 1) return 0;
        vector<long long> best(n, LLONG_MAX);
        vector<char> inTree(n, 0);
        best[0] = 0;
        long long total = 0;
        for (int added = 0; added < n; added++) {
            int u = -1;
            for (int v = 0; v < n; v++)
                if (!inTree[v] && (u == -1 || best[v] < best[u])) u = v;
            inTree[u] = 1;
            total += best[u];
            for (int v = 0; v < n; v++) {
                if (inTree[v]) continue;
                long long d = group && (*group)[v] == (*group)[u]
                                  ? 0
                                  : llabs((long long)points[u][0] - points[v][0]) +
                                        llabs((long long)points[u][1] - points[v][1]);
                best[v] = min(best[v], d);
            }
        }
        return total;
    }

public:
    int minCostConnectPoints(vector<vector<int>>& points) { return densePrim(points, nullptr); }

    int minCostWithExisting(vector<vector<int>>& points, vector<vector<int>>& existing) {
        int n = points.size();
        vector<int> parent(n);
        iota(parent.begin(), parent.end(), 0);
        auto find = [&](int x) {
            while (parent[x] != x) x = parent[x] = parent[parent[x]];  // path halving
            return x;
        };
        for (auto& e : existing) {
            for (int i : e)
                if (i < 0 || i >= n) throw invalid_argument("point index is out of range");
            parent[find(e[0])] = find(e[1]);
        }
        vector<int> group(n);
        for (int i = 0; i < n; i++) group[i] = find(i);
        return densePrim(points, &group);
    }
};
