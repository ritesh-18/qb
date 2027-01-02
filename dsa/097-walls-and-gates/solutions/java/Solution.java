// L1, L2: multi-source BFS from every gate, writing distances in place: O(rows * cols).
// L3: the same BFS also carries which gate each room was reached from (gates seeded in row-major
//     order), returned alongside the distances without touching the input.
import java.util.*;

class Solution {
    private static final int INF = 2147483647;
    private static final int WALL = -1;
    private static final int GATE = 0;

    /** Fills dist (steps to the nearest gate) and src (flat index of that gate, -1 if none). */
    private static void bfs(int[][] rooms, int[] dist, int[] src) {
        int rows = rooms.length, cols = rows == 0 ? 0 : rooms[0].length;
        Arrays.fill(src, -1);
        int[] queue = new int[rows * cols];
        int tail = 0;
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                int idx = r * cols + c;
                int v = rooms[r][c];
                if (v == GATE) {
                    dist[idx] = 0;
                    src[idx] = idx;
                    queue[tail++] = idx;
                } else {
                    dist[idx] = v == WALL ? WALL : INF;
                }
            }
        }
        for (int head = 0; head < tail; head++) {
            int u = queue[head];
            int r = u / cols, c = u % cols;
            int[] next = {r > 0 ? u - cols : -1, r + 1 < rows ? u + cols : -1,
                          c > 0 ? u - 1 : -1, c + 1 < cols ? u + 1 : -1};
            for (int v : next) {
                if (v >= 0 && dist[v] == INF) {
                    dist[v] = dist[u] + 1;
                    src[v] = src[u];
                    queue[tail++] = v;
                }
            }
        }
    }

    public void wallsAndGates(int[][] rooms) {
        int rows = rooms.length, cols = rows == 0 ? 0 : rooms[0].length;
        int[] dist = new int[rows * cols], src = new int[rows * cols];
        bfs(rooms, dist, src);
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) rooms[r][c] = dist[r * cols + c];
        }
    }

    public NearestGate nearestGate(int[][] rooms) {
        int rows = rooms.length, cols = rows == 0 ? 0 : rooms[0].length;
        int[] dist = new int[rows * cols], src = new int[rows * cols];
        bfs(rooms, dist, src);
        int[][] distance = new int[rows][cols];
        int[][][] gate = new int[rows][cols][];
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                int idx = r * cols + c;
                distance[r][c] = dist[idx];
                int s = src[idx];
                gate[r][c] = s == -1 ? null : new int[] {s / cols, s % cols};
            }
        }
        return new NearestGate(distance, gate);
    }
}
