// 102 · Redundant Connection
// L1/L2: union-find; the first edge joining two already-connected nodes closes the cycle.
//    O(n · α(n)).
// L3 (directed): find a node with two parents (candidate edges `first`, `second`), skip
//    `second`, and union the rest: a cycle then means `first` (or the cycle edge if no node
//    has two parents) is redundant; otherwise `second` is. O(n · α(n)).

class Solution {
    struct DSU {
        vector<int> parent, size;
        explicit DSU(int n) : parent(n + 1), size(n + 1, 1) { iota(parent.begin(), parent.end(), 0); }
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
        // False if a and b were already connected (the edge closes a cycle).
        bool unite(int a, int b) {
            int ra = find(a), rb = find(b);
            if (ra == rb) return false;
            if (size[ra] < size[rb]) swap(ra, rb);
            parent[rb] = ra;
            size[ra] += size[rb];
            return true;
        }
    };

    static int validate(const vector<vector<int>>& edges) {
        int n = edges.size();
        if (n == 0) throw invalid_argument("edges must not be empty");
        for (auto& e : edges)
            for (int x : e)
                if (x < 1 || x > n) throw invalid_argument("node is out of range");
        return n;
    }

public:
    vector<int> findRedundantConnection(vector<vector<int>>& edges) {
        int n = validate(edges);
        DSU dsu(n);
        for (auto& e : edges)
            if (!dsu.unite(e[0], e[1])) return {e[0], e[1]};
        throw runtime_error("no redundant edge: input is not a tree plus one edge");
    }

    vector<int> findRedundantDirectedConnection(vector<vector<int>>& edges) {
        int n = validate(edges);
        vector<int> parentEdge(n + 1, -1);
        int first = -1, second = -1;
        for (int i = 0; i < n; i++) {
            int child = edges[i][1];
            if (parentEdge[child] == -1) parentEdge[child] = i;
            else {
                first = parentEdge[child];
                second = i;
            }
        }
        DSU dsu(n);
        for (int i = 0; i < n; i++) {
            if (i == second) continue;
            if (!dsu.unite(edges[i][0], edges[i][1])) return first == -1 ? edges[i] : edges[first];
        }
        return edges[second];
    }
};
