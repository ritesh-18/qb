// 097 · Walls and Gates
// Multi-source BFS from every gate, seeded in row-major order. Each BFS level then leaves
// the queue sorted by gate index, so the first parent to reach a room carries the
// tie-breaking nearest gate. O(rows · cols).

class Solution {
    static constexpr int INF = 2147483647, WALL = -1, GATE = 0;

    // dist = steps to the nearest gate (or WALL / INF); src = flat index of that gate or -1.
    static void bfs(const vector<vector<int>>& rooms, vector<int>& dist, vector<int>& src) {
        int rows = rooms.size(), cols = rows ? rooms[0].size() : 0;
        dist.assign(rows * cols, 0);
        src.assign(rows * cols, -1);
        vector<int> queue;
        queue.reserve(rows * cols);
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++) {
                int idx = r * cols + c, v = rooms[r][c];
                if (v == GATE) {
                    src[idx] = idx;
                    queue.push_back(idx);
                } else {
                    dist[idx] = v == WALL ? WALL : INF;
                }
            }
        for (size_t head = 0; head < queue.size(); head++) {
            int u = queue[head], r = u / cols, c = u % cols;
            auto relax = [&](int v) {
                if (dist[v] == INF) {  // only unvisited rooms are still at INF
                    dist[v] = dist[u] + 1;
                    src[v] = src[u];
                    queue.push_back(v);
                }
            };
            if (r > 0) relax(u - cols);
            if (r + 1 < rows) relax(u + cols);
            if (c > 0) relax(u - 1);
            if (c + 1 < cols) relax(u + 1);
        }
    }

public:
    void wallsAndGates(vector<vector<int>>& rooms) {
        vector<int> dist, src;
        bfs(rooms, dist, src);
        int rows = rooms.size(), cols = rows ? rooms[0].size() : 0;
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++) rooms[r][c] = dist[r * cols + c];
    }

    NearestGate nearestGate(vector<vector<int>>& rooms) {
        vector<int> dist, src;
        bfs(rooms, dist, src);
        int rows = rooms.size(), cols = rows ? rooms[0].size() : 0;
        NearestGate out;
        out.distance.assign(rows, vector<int>(cols));
        out.gate.assign(rows, vector<optional<vector<int>>>(cols));
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++) {
                int idx = r * cols + c, s = src[idx];
                out.distance[r][c] = dist[idx];
                if (s != -1) out.gate[r][c] = vector<int>{s / cols, s % cols};
            }
        return out;
    }
};
