// 101 · Number of Connected Components in an Undirected Graph
// Union-find with union by size and path compression: every operation is effectively O(1)
// (inverse Ackermann) and nothing recurses.
// L1/L2 countComponents: O(n + E · α(n)). L3 componentsAfterEach: the count after each edge.

class UnionFind {
    vector<int> parent, size;
    int components;

    void check(int x) const {
        if (x < 0 || x >= (int)parent.size()) throw invalid_argument("node is out of range");
    }

public:
    UnionFind(int n) {
        if (n < 0) throw invalid_argument("n must be a non-negative integer");
        parent.resize(n);
        iota(parent.begin(), parent.end(), 0);
        size.assign(n, 1);
        components = n;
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
        if (size[ra] < size[rb]) swap(ra, rb);
        parent[rb] = ra;  // attach the smaller tree under the larger
        size[ra] += size[rb];
        components--;
        return true;
    }

    bool connected(int a, int b) { return find(a) == find(b); }

    int count() { return components; }
};

class Solution {
public:
    int countComponents(int n, vector<vector<int>>& edges) {
        UnionFind uf(n);
        for (auto& e : edges) uf.union_(e[0], e[1]);
        return uf.count();
    }

    vector<int> componentsAfterEach(int n, vector<vector<int>>& edges) {
        UnionFind uf(n);
        vector<int> out;
        out.reserve(edges.size());
        for (auto& e : edges) {
            uf.union_(e[0], e[1]);
            out.push_back(uf.count());
        }
        return out;
    }
};
