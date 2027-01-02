// 100 · Graph Valid Tree
// UnionFind: path compression + union by size, near-O(1) amortized per operation.
// L1/L2 validTree: exactly n - 1 edges and no edge closes a cycle. O(n + E · α(n)).
// L3 findRedundantConnection: the first edge joining two connected nodes. O(n · α(n)).

class UnionFind {
    vector<int> parent, size;
    int sets;

    void check(int x) const {
        if (x < 0 || x >= (int)parent.size()) throw invalid_argument("element is out of range");
    }

public:
    UnionFind(int n) {
        if (n < 0) throw invalid_argument("bad size");
        parent.resize(n);
        iota(parent.begin(), parent.end(), 0);
        size.assign(n, 1);
        sets = n;
    }

    int find(int x) {
        check(x);
        int root = x;
        while (parent[root] != root) root = parent[root];
        while (parent[x] != root) {  // path compression
            int next = parent[x];
            parent[x] = root;
            x = next;
        }
        return root;
    }

    bool union_(int a, int b) {
        int ra = find(a), rb = find(b);
        if (ra == rb) return false;
        if (size[ra] < size[rb]) swap(ra, rb);  // hang the smaller tree under the larger
        parent[rb] = ra;
        size[ra] += size[rb];
        sets--;
        return true;
    }

    bool connected(int a, int b) { return find(a) == find(b); }

    int components() { return sets; }

    int componentSize(int x) { return size[find(x)]; }
};

class Solution {
public:
    bool validTree(int n, vector<vector<int>>& edges) {
        if (n < 1) throw invalid_argument("n must be at least 1");
        for (auto& e : edges)
            for (int x : e)
                if (x < 0 || x >= n) throw invalid_argument("node is out of range");
        // With n - 1 edges, "no cycle" and "connected" mean the same thing.
        if ((int)edges.size() != n - 1) return false;
        UnionFind uf(n);
        for (auto& e : edges)
            if (!uf.union_(e[0], e[1])) return false;
        return true;
    }

    vector<int> findRedundantConnection(vector<vector<int>>& edges) {
        int n = edges.size();
        if (n == 0) throw invalid_argument("edges must not be empty");
        for (auto& e : edges)
            for (int x : e)
                if (x < 1 || x > n) throw invalid_argument("node is out of range");
        UnionFind uf(n + 1);  // nodes are 1-based
        for (auto& e : edges)
            if (!uf.union_(e[0], e[1])) return {e[0], e[1]};
        throw invalid_argument("no redundant edge found");
    }
};
